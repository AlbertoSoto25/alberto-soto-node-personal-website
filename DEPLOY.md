# Deployment guide — Node.js personal website backend

## Prerequisites

- AWS CLI v2 configured (`aws configure`)
- An S3 bucket to hold the Lambda ZIP (can reuse the existing code bucket)
- The DynamoDB rate-limits table already created (by the existing `storage.yaml` stack)

---

## 1. Fill in the parameter files

Edit `cloudformation/parameters/dev.json` (and `prod.json`) and replace every
`REPLACE_WITH_*` placeholder:

| ParameterKey | What to set |
|---|---|
| `LambdaCodeBucket` | S3 bucket where you will upload the ZIP |
| `LambdaCodeKey` | S3 key for the ZIP, e.g. `releases/personal-website-node-backend-1.0.0.zip` |
| `DynamoDBTableArn` | ARN of the existing rate-limits table (from the storage stack output `TableArn`) |
| `DynamoDBTableName` | Name of the existing rate-limits table (from storage stack output `TableName`) |
| `BedrockGuardrailId` | Bedrock guardrail ID |
| `CorsAllowedOrigins` | Your site origin, e.g. `https://albertosotogonzalez.com` |

All other parameters have sensible defaults.

---

## 2. Package the Lambda

```bash
npm run package
```

This installs production-only dependencies into a clean `.build/` directory and
produces `function.zip`.

---

## 3. Upload the ZIP to S3

```bash
aws s3 cp function.zip \
  s3://YOUR_CODE_BUCKET/releases/personal-website-node-backend-1.0.0.zip \
  --region eu-west-3
```

---

## 4. Validate the CloudFormation template

```bash
aws cloudformation validate-template \
  --template-body file://cloudformation/compute.yaml \
  --region eu-west-3
```

---

## 5. Deploy

### First deployment

```bash
aws cloudformation create-stack \
  --stack-name dev-alberto-soto-personal-website-node \
  --template-body file://cloudformation/compute.yaml \
  --parameters file://cloudformation/parameters/dev.json \
  --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM \
  --region eu-west-3

aws cloudformation wait stack-create-complete \
  --stack-name dev-alberto-soto-personal-website-node \
  --region eu-west-3
```

### Subsequent updates

```bash
aws cloudformation update-stack \
  --stack-name dev-alberto-soto-personal-website-node \
  --template-body file://cloudformation/compute.yaml \
  --parameters file://cloudformation/parameters/dev.json \
  --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM \
  --region eu-west-3

aws cloudformation wait stack-update-complete \
  --stack-name dev-alberto-soto-personal-website-node \
  --region eu-west-3
```

---

## 6. Get the Function URL

```bash
aws cloudformation describe-stacks \
  --stack-name dev-alberto-soto-personal-website-node \
  --region eu-west-3 \
  --query "Stacks[0].Outputs[*].{Key:OutputKey,Value:OutputValue}" \
  --output table
```

The `FunctionUrl` output is the endpoint to configure in your SPA.

---

## 7. Update the Lambda code (code-only redeploy)

If you only changed application code (no IAM or config changes), you can update
the Lambda directly without touching CloudFormation:

```bash
npm run package

aws s3 cp function.zip \
  s3://YOUR_CODE_BUCKET/releases/personal-website-node-backend-1.0.0.zip \
  --region eu-west-3

aws lambda update-function-code \
  --function-name dev-personal-website-node-backend \
  --s3-bucket YOUR_CODE_BUCKET \
  --s3-key releases/personal-website-node-backend-1.0.0.zip \
  --region eu-west-3
```

---

## Promoting to prod

Repeat steps 2–6 using `prod.json` and stack name `prod-alberto-soto-personal-website-node`.

---

## Troubleshooting

```bash
aws cloudformation describe-stack-events \
  --stack-name dev-alberto-soto-personal-website-node \
  --region eu-west-3 \
  --query "StackEvents[?ResourceStatus=='CREATE_FAILED'].[LogicalResourceId,ResourceStatusReason]" \
  --output table
```
