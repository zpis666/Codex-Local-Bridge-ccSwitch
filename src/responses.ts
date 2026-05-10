import { ProxyMessageRole, ResponsesRequest, UpstreamChatMessage } from "./types";

interface InputContentPart {
  type?: string;
  text?: string;
  content?: string;
}

interface InputItem {
  type?: string;
  role?: ProxyMessageRole;
  content?: string | InputContentPart[] | { text?: string };
}

function readContent(content: InputItem["content"]): string {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part?.text === "string") {
          return part.text;
        }
        if (typeof part?.content === "string") {
          return part.content;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }

  if (content && typeof content === "object" && typeof content.text === "string") {
    return content.text;
  }

  return "";
}

function normalizeInputRole(role: ProxyMessageRole | undefined): UpstreamChatMessage["role"] {
  if (role === "system" || role === "developer") {
    return "system";
  }

  if (role === "assistant" || role === "tool") {
    return role;
  }

  return "user";
}

export function responsesInputToMessages(request: ResponsesRequest): UpstreamChatMessage[] {
  const messages: UpstreamChatMessage[] = [];

  if (request.instructions?.trim()) {
    messages.push({
      role: "system",
      content: request.instructions.trim()
    });
  }

  if (typeof request.input === "string") {
    messages.push({
      role: "user",
      content: request.input
    });
    return messages;
  }

  if (Array.isArray(request.input)) {
    for (const rawItem of request.input as InputItem[]) {
      const role = normalizeInputRole(rawItem.role);
      const content = readContent(rawItem.content);
      if (!content.trim()) {
        continue;
      }

      messages.push({
        role,
        content
      });
    }
  }

  if (messages.length === 0) {
    messages.push({
      role: "user",
      content: "你好，请继续。"
    });
  }

  return messages;
}

export function buildResponsesJson(args: {
  model: string;
  outputText: string;
}): Record<string, unknown> {
  const responseId = `resp_${Date.now()}`;
  const outputItemId = `msg_${Date.now()}`;
  return {
    id: responseId,
    object: "response",
    created_at: Math.floor(Date.now() / 1000),
    status: "completed",
    error: null,
    incomplete_details: null,
    instructions: null,
    max_output_tokens: null,
    model: args.model,
    output: [
      {
        id: outputItemId,
        type: "message",
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "output_text",
            text: args.outputText,
            annotations: []
          }
        ]
      }
    ],
    output_text: args.outputText,
    parallel_tool_calls: false,
    temperature: null,
    tool_choice: "none",
    tools: [],
    top_p: null
  };
}

export function buildResponsesSseEvents(args: {
  model: string;
  outputText: string;
}): string[] {
  const responseId = `resp_${Date.now()}`;
  const itemId = `msg_${Date.now()}`;
  const contentIndex = 0;
  const lines: string[] = [];

  const pushEvent = (payload: Record<string, unknown>): void => {
    lines.push(`data: ${JSON.stringify(payload)}\n\n`);
  };

  pushEvent({
    type: "response.created",
    response: {
      id: responseId,
      object: "response",
      created_at: Math.floor(Date.now() / 1000),
      status: "in_progress",
      model: args.model
    }
  });

  pushEvent({
    type: "response.output_item.added",
    output_index: 0,
    item: {
      id: itemId,
      type: "message",
      role: "assistant",
      status: "in_progress",
      content: []
    }
  });

  pushEvent({
    type: "response.content_part.added",
    item_id: itemId,
    output_index: 0,
    content_index: contentIndex,
    part: {
      type: "output_text",
      text: ""
    }
  });

  for (const chunk of chunkText(args.outputText, 80)) {
    pushEvent({
      type: "response.output_text.delta",
      item_id: itemId,
      output_index: 0,
      content_index: contentIndex,
      delta: chunk
    });
  }

  pushEvent({
    type: "response.output_text.done",
    item_id: itemId,
    output_index: 0,
    content_index: contentIndex,
    text: args.outputText
  });

  pushEvent({
    type: "response.content_part.done",
    item_id: itemId,
    output_index: 0,
    content_index: contentIndex,
    part: {
      type: "output_text",
      text: args.outputText
    }
  });

  pushEvent({
    type: "response.output_item.done",
    output_index: 0,
    item: {
      id: itemId,
      type: "message",
      role: "assistant",
      status: "completed",
      content: [
        {
          type: "output_text",
          text: args.outputText,
          annotations: []
        }
      ]
    }
  });

  pushEvent({
    type: "response.completed",
    response: buildResponsesJson({
      model: args.model,
      outputText: args.outputText
    })
  });

  lines.push("data: [DONE]\n\n");
  return lines;
}

function chunkText(text: string, maxChunkLength: number): string[] {
  if (!text) {
    return [""];
  }

  const chunks: string[] = [];
  for (let index = 0; index < text.length; index += maxChunkLength) {
    chunks.push(text.slice(index, index + maxChunkLength));
  }
  return chunks;
}
