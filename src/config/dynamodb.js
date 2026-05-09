import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const rateLimitConfig = {
  tableName: requireEnv('DYNAMODB_TABLE_NAME'),
  dailyMax: (() => {
    const val = parseInt(requireEnv('RATE_LIMIT_DAILY_MAX'), 10);
    if (isNaN(val) || val <= 0) throw new Error('RATE_LIMIT_DAILY_MAX must be a positive integer');
    return val;
  })(),
};

export const dynamoDbClient = DynamoDBDocumentClient.from(new DynamoDBClient());
