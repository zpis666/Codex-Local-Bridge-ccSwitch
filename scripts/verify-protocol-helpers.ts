import assert from "node:assert/strict";
import {
  buildChatCompletionsJson,
  chatCompletionsToResponsesRequest,
  isProbeRequest
} from "../src/protocol";
import { responsesInputToMessages } from "../src/responses";
import type { ChatCompletionsRequest } from "../src/types";

function main(): void {
  assert.equal(isProbeRequest({ model: "deepseek-v4-flash", stream: false }), true);
  assert.equal(
    isProbeRequest({
      model: "deepseek-v4-flash",
      stream: false,
      input: "hello"
    }),
    false
  );

  const chatRequest: ChatCompletionsRequest = {
    model: "deepseek-v4-flash",
    stream: true,
    temperature: 0.2,
    max_tokens: 128,
    messages: [
      { role: "system", content: "You are helpful" },
      { role: "user", content: "Hello" }
    ]
  };

  const responsesRequest = chatCompletionsToResponsesRequest(chatRequest);
  assert.equal(responsesRequest.model, "deepseek-v4-flash");
  assert.equal(responsesRequest.stream, true);
  assert.equal(responsesRequest.instructions, "You are helpful");
  assert.deepEqual(responsesRequest.input, [{ role: "user", content: "Hello" }]);

  const developerChatRequest = {
    model: "deepseek-v4-flash",
    messages: [
      { role: "developer", content: "Always answer in one sentence." },
      { role: "user", content: "Hello" }
    ]
  } as ChatCompletionsRequest;
  const developerResponsesRequest = chatCompletionsToResponsesRequest(developerChatRequest);
  assert.equal(
    developerResponsesRequest.instructions,
    "Always answer in one sentence.",
    "developer role should be normalized into instructions"
  );
  assert.deepEqual(
    developerResponsesRequest.input,
    [{ role: "user", content: "Hello" }],
    "developer role should not be forwarded as a chat message"
  );

  const emptyChatRequest: ChatCompletionsRequest = {
    model: "deepseek-v4-flash",
    messages: []
  };
  const emptyResponsesRequest = chatCompletionsToResponsesRequest(emptyChatRequest);
  assert.equal(isProbeRequest(emptyResponsesRequest), true);

  const chatResponse = buildChatCompletionsJson({
    model: "deepseek-v4-flash",
    outputText: "Hi there"
  });
  assert.equal(chatResponse.object, "chat.completion");
  assert.equal(chatResponse.model, "deepseek-v4-flash");
  assert.equal(chatResponse.choices[0]?.message?.content, "Hi there");

  const normalizedMessages = responsesInputToMessages({
    model: "deepseek-v4-flash",
    input: [
      { role: "developer", content: "Always answer briefly." },
      { role: "user", content: "hello" }
    ]
  });
  assert.deepEqual(normalizedMessages, [
    { role: "system", content: "Always answer briefly." },
    { role: "user", content: "hello" }
  ]);

  const fallbackMessages = responsesInputToMessages({
    model: "deepseek-v4-flash",
    input: [
      { role: "foo", content: "fallback to user" }
    ]
  });
  assert.deepEqual(fallbackMessages, [
    { role: "user", content: "fallback to user" }
  ]);

  console.log("protocol helper verification passed");
}

main();
