import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { dynamoDbClient, rateLimitConfig } from '../config/dynamodb.js';

const TTL_WINDOW_SECONDS = 86_400;

export async function isAllowed(key) {
  const expiry = Math.floor(Date.now() / 1000) + TTL_WINDOW_SECONDS;

  try {
    await dynamoDbClient.send(
      new UpdateCommand({
        TableName: rateLimitConfig.tableName,
        Key: { id: key },
        ConditionExpression: 'attribute_not_exists(id) OR #cnt < :limit',
        UpdateExpression:
          'SET #cnt = if_not_exists(#cnt, :zero) + :incr, #ttl = if_not_exists(#ttl, :expiry)',
        ExpressionAttributeNames: {
          '#cnt': 'count',
          '#ttl': 'ttl',
        },
        ExpressionAttributeValues: {
          ':limit': rateLimitConfig.dailyMax,
          ':zero': 0,
          ':incr': 1,
          ':expiry': expiry,
        },
      }),
    );
    return true;
  } catch (err) {
    if (err.name === 'ConditionalCheckFailedException') return false;
    throw err;
  }
}
