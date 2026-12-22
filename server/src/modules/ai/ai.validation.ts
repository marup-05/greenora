import { z } from "zod";

export const aiChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z
    .string()
    .trim()
    .min(1, "Message content cannot be empty")
    .max(2000, "Message content is too long"),
});

export const aiChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a grocery question")
    .max(1000, "Message must be at most 1000 characters"),
  history: z
    .array(aiChatMessageSchema)
    .max(12, "Conversation history is too long")
    .optional()
    .default([]),
});

export type AiChatMessageInput = z.infer<typeof aiChatMessageSchema>;
export type AiChatRequestInput = z.infer<typeof aiChatRequestSchema>;
