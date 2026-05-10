import { buildResponsesJson } from "./responses";
import {
  ChatCompletionsRequest,
  ChatCompletionsMessage,
  ResponsesRequest
} from "./types";

function normalizeChatContent(content: ChatCompletionsMessage["content"]): string {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => part?.text || "")
      .filter(Boolean)
      .join("\n");
  }

  return "";
}

function isInstructionRole(role: ChatCompletionsMessage["role"]): boolean {
  return role === "system" || role === "developer";
}

function normalizeInputRole(role: ChatCompletionsMessage["role"]): "user" | "assistant" | "tool" {
  if (role === "assistant" || role === "tool") {
    return role;
  }

  return "user";
}

export function isProbeRequest(request: Partial<ResponsesRequest>): boolean {
  const hasInput = request.input !== undefined && request.input !== null && request.input !== "";
  const hasInstructions = typeof request.instructions === "string" && request.instructions.trim().length > 0;
  const hasTools = Array.isArray(request.tools) && request.tools.length > 0;
  return !hasInput && !hasInstructions && !hasTools;
}

export function chatCompletionsToResponsesRequest(
  request: ChatCompletionsRequest
): ResponsesRequest {
  const instructions = (request.messages || [])
    .filter((message) => isInstructionRole(message.role))
    .map((message) => normalizeChatContent(message.content))
    .filter(Boolean)
    .join("\n\n");

  const input = (request.messages || [])
    .filter((message) => !isInstructionRole(message.role))
    .map((message) => ({
      role: normalizeInputRole(message.role),
      content: normalizeChatContent(message.content)
    }))
    .filter((message) => message.content);

  const output: ResponsesRequest = {
    model: request.model,
    stream: request.stream,
    temperature: request.temperature,
    max_output_tokens: request.max_tokens
  };

  if (instructions) {
    output.instructions = instructions;
  }

  if (input.length > 0) {
    output.input = input;
  }

  return output;
}

export function buildChatCompletionsJson(args: {
  model: string;
  outputText: string;
}): Record<string, unknown> {
  const now = Math.floor(Date.now() / 1000);
  const id = `chatcmpl_${Date.now()}`;

  return {
    id,
    object: "chat.completion",
    created: now,
    model: args.model,
    choices: [
      {
        index: 0,
        finish_reason: "stop",
        message: {
          role: "assistant",
          content: args.outputText
        }
      }
    ]
  };
}

export function buildProbeResponse(model: string): Record<string, unknown> {
  return buildResponsesJson({
    model,
    outputText: ""
  });
}
