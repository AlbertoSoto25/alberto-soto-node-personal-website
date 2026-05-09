# alberto-soto-node-personal-website — Backend

> Node.js Lambda backend that powers the AI assistant on [albertosotogonzalez.com](https://albertosotogonzalez.com).  
> Visitors can ask questions about Alberto and receive real-time, token-by-token answers streamed directly from Amazon Bedrock.

---

## Overview

This is a zero-framework Node.js backend designed to run as an AWS Lambda function. It exposes a small HTTP API that:

1. Accepts a question from a visitor on Alberto's personal website
2. Enforces a per-visitor daily rate limit via DynamoDB
3. Calls Amazon Bedrock (`ConverseStream`) to get a streaming LLM response
4. Pipes each token back to the client in real time via Lambda response streaming

The service is intentionally minimal — no Express, no Fastify, no ORM. Just Node.js ES modules, the AWS SDK v3, and the Lambda streaming runtime.

---

## Architecture

**AWS services used:**

| Service | Role |
|---|---|
| AWS Lambda | Compute — runs the Node.js handler |
| Amazon Bedrock | LLM inference (`ConverseStreamCommand`) |
| Amazon DynamoDB | Daily rate-limit counters (TTL-based) |
| Amazon S3 | Stores the deployment ZIP |
| AWS CloudFormation | Infrastructure as code |
| AWS IAM | Least-privilege execution role |

---

## Streaming Responses

### Why streaming matters

Without streaming, the client has to wait for the entire LLM response to be generated before receiving a single byte. For a 300-token answer that takes 4 seconds to generate, the user stares at a blank screen for 4 seconds and then sees the full text appear at once — which feels slow and unresponsive.

With streaming, the first token arrives in under a second and the answer appears word-by-word, exactly like ChatGPT — dramatically improving perceived performance.

### How it works in Lambda

AWS Lambda's [response streaming](https://docs.aws.amazon.com/lambda/latest/dg/configuration-response-streaming.html) feature (available on Lambda Function URLs) allows a handler to write to a `responseStream` progressively, flushing bytes to the client as they are produced rather than buffering the full response.

The Lambda Node.js runtime exposes a global `awslambda` namespace that provides two primitives:

- **`awslambda.streamifyResponse(handler)`** — wraps the handler to activate streaming mode. The runtime switches from the standard request/response model to a chunked transfer model.
- **`awslambda.HttpResponseStream.from(responseStream, metadata)`** — attaches HTTP metadata (status code, headers) to the stream before the first byte is written. This must be called before any `write()` calls.

```js
// src/index.js — handler entry point
export const handler = awslambda.streamifyResponse(async (event, responseStream, _context) => {
  const controller = route(method, path);
  await controller.handle(event, responseStream);
});

// src/controllers/askController.js — committing headers and streaming
responseStream = awslambda.HttpResponseStream.from(responseStream, {
  statusCode: 200,
  headers: { 'Content-Type': 'text/plain; charset=utf-8' },
});
await streamAnswer(question, responseStream);

// src/services/askService.js — piping Bedrock chunks
for await (const event of response.stream) {
  const chunk = event.contentBlockDelta?.delta?.text;
  if (chunk) responseStream.write(chunk);
}
responseStream.end();
```

### API Gateway REST API streaming (November 2025)

In November 2025, Amazon API Gateway added [response streaming support for REST APIs](https://aws.amazon.com/about-aws/whats-new/2025/11/api-gateway-response-streaming-rest-apis/), extending the same capability to proxy integrations. This project uses Lambda Function URLs directly (which have supported streaming since the feature launched), so there is no API Gateway hop — the client connects straight to the Lambda endpoint with zero additional latency or cost.

Key technical differences to be aware of:

| | Lambda Function URL (this project) | API Gateway REST (streaming) |
|---|---|---|
| Idle timeout | No hard idle timeout | 5 min (regional/private), 30 s (edge) |
| Max payload | 20 MB | 10 MB |
| Cost | Per-request + duration | Per-request + data transfer |
| Setup | Single resource | API Gateway + integration config |

---

## Rate Limiting

Rate limiting is implemented with a single DynamoDB conditional write per request — no additional reads, no Lambda warming needed.

**Strategy:** for a composite key `{ip}:{visitorId}`, an `UpdateItem` with a `ConditionExpression` atomically increments the counter only if it is below the daily maximum. If the condition fails, `ConditionalCheckFailedException` is caught and the request is rejected with `429`.

A TTL attribute is set on the first write for the key, expiring the item after 24 hours. DynamoDB handles cleanup automatically.

```
Key      → "{client-ip}:{visitorId}"
Counter  → increments on each allowed request
TTL      → set once, 24 h from first request
Limit    → RATE_LIMIT_DAILY_MAX (env var)
```

---

## Environment Variables

All configuration is injected via environment variables. The Lambda execution role provides AWS credentials automatically — no key/secret variables are needed.

### Required

| Variable | Description |
|---|---|
| `BEDROCK_MODEL_ID` | Bedrock model ID, e.g. `amazon.nova-micro-v1:0` |
| `BEDROCK_MAX_TOKENS` | Maximum tokens in the LLM response, e.g. `512` |
| `BEDROCK_SYSTEM_PROMPT_KEY` | Key into the prompt library, e.g. `alberto_assistant` |
| `BEDROCK_GUARDRAIL_ID` | Bedrock Guardrail ID for content filtering |
| `DYNAMODB_TABLE_NAME` | DynamoDB table name for rate-limit counters |
| `RATE_LIMIT_DAILY_MAX` | Max requests per visitor per 24 h, e.g. `5` |

### Optional

| Variable | Default | Description |
|---|---|---|
| `BEDROCK_GUARDRAIL_VERSION` | `DRAFT` | Guardrail version to apply |
| `BEDROCK_TEMPERATURE` | _(model default)_ | Sampling temperature `[0, 1]` |
| `CORS_ALLOWED_ORIGINS` | _(none — all origins blocked)_ | Comma-separated list of allowed origins, e.g. `https://albertosotogonzalez.com` |
| `AWS_DEFAULT_REGION` | Set by Lambda runtime | Only needed for local testing |

---

## Prompt Library

System prompts and seed conversation turns are stored as JSON files under `resources/prompts/` and loaded once at cold start. Keeping prompts in files (rather than environment variables) avoids the 4 KB env var limit and makes them easy to review and version-control.

Each JSON file has the shape:

```json
{
  "systemPrompt": "...",
  "seedTurns": [
    { "userContent": "...", "assistantContent": "..." }
  ]
}
```

`seedTurns` are injected as prior conversation turns before the user's question, giving the model concrete examples of the expected tone and style without repeating those instructions in the system prompt.

---

## Bedrock Integration

The service uses `ConverseStreamCommand` from `@aws-sdk/client-bedrock-runtime` — the streaming variant of the [Converse API](https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html), which provides a unified interface across all Bedrock-supported models.

Bedrock Guardrails are applied in `sync` stream processing mode, meaning guardrail checks happen as chunks arrive rather than after the full response — blocking harmful content at the earliest possible point while still streaming.

The `BedrockRuntimeClient` is instantiated at module load time (outside the handler) so it is reused across warm invocations.

---

## Prerequisites

- Node.js >= 22
- AWS CLI v2 configured (`aws configure`)
- An S3 bucket for the Lambda deployment ZIP
- A DynamoDB table for rate-limit counters (created by `cloudformation/storage.yaml` if you have it, or manually)
- A Bedrock Guardrail (can be a pass-through DRAFT guardrail for development)
- Bedrock model access enabled in your AWS account for the chosen model

---

## Local Development

The project has no local server mode — it is designed exclusively for the Lambda streaming runtime. For local testing you can use the [AWS Lambda Runtime Interface Emulator (RIE)](https://github.com/aws/aws-lambda-runtime-interface-emulator) or invoke functions directly with the AWS CLI.

Copy `.env.example` to `.env` and fill in real values, then source it before running RIE:

```bash
cp .env.example .env
# edit .env with your values
export $(grep -v '^#' .env | xargs)
```

---
