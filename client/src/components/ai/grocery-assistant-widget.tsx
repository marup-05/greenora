"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import {
  AlertCircle,
  ArrowUpRight,
  Clock,
  Leaf,
  RotateCcw,
  Send,
  ShoppingBasket,
  Sparkles,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { ApiError, apiRequest, getErrorMessage } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

interface AiProductSuggestion {
  id: string;
  name: string;
  effectivePrice: number;
  price: number;
  discountPercent: number;
  unit: string;
  stock: number;
  inStock: boolean;
  imageUrl: string;
  storeName: string;
  categoryName: string;
}

interface AiChatResponse {
  reply: string;
  model: string;
  products: AiProductSuggestion[];
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  products?: AiProductSuggestion[];
  timestamp: string;
}

interface ChatErrorState {
  message: string;
  isRateLimit: boolean;
  retryText: string;
}

const MAX_MESSAGE_LENGTH = 1000;

const SUGGESTED_QUESTIONS = [
  "Build a weekly grocery list for 2 people",
  "What ingredients do I need for chicken biryani?",
  "Recommend fresh in-stock vegetables & fruits",
  "Suggest alternatives if an item is out of stock",
  "How much rice and oil should I buy for a week?",
];

const THINKING_PHRASES = [
  "Checking live Greenora catalogue...",
  "Finding fresh suggestions for you...",
  "Preparing your grocery advice...",
];

function createMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function renderInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listType: "ul" | "ol" | null = null;

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0 || !listType) return;
    const Tag = listType;
    blocks.push(
      <Tag
        key={`${keyPrefix}-list-${blocks.length}`}
        className={cn(
          "my-1.5 space-y-1 pl-4 text-[13px] leading-relaxed text-foreground/90",
          listType === "ul" ? "list-disc marker:text-primary" : "list-decimal marker:font-medium marker:text-primary",
        )}
      >
        {listItems.map((item, idx) => (
          <li key={idx}>{renderInlineBold(item)}</li>
        ))}
      </Tag>,
    );
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`empty-${index}`);
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (listType !== "ul") flushList(`switch-${index}`);
      listType = "ul";
      listItems.push(bulletMatch[1]);
      return;
    }

    const numberedMatch = line.match(/^\d+\.\s+(.*)$/);
    if (numberedMatch) {
      if (listType !== "ol") flushList(`switch-${index}`);
      listType = "ol";
      listItems.push(numberedMatch[1]);
      return;
    }

    flushList(`para-${index}`);

    const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
    if (headingMatch) {
      blocks.push(
        <p
          key={`h-${index}`}
          className="mt-2.5 mb-1 text-[13px] font-semibold text-primary-hover"
        >
          {renderInlineBold(headingMatch[1])}
        </p>,
      );
      return;
    }

    blocks.push(
      <p key={`p-${index}`} className="text-[13px] leading-relaxed text-foreground/90">
        {renderInlineBold(line)}
      </p>,
    );
  });

  flushList("end");

  return <div className="space-y-1.5 break-words">{blocks}</div>;
}

function ThinkingIndicator({ reducedMotion }: { reducedMotion: boolean }) {
  const [phraseIndex, setPhraseIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % THINKING_PHRASES.length);
    }, 2400);
    return () => window.clearInterval(id);
  }, []);

  return (
    <motion.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="flex items-start gap-2.5"
      role="status"
      aria-live="polite"
    >
      <div className="relative mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-emerald-600 text-white shadow-sm ring-2 ring-white/80">
        <motion.div
          animate={
            reducedMotion
              ? undefined
              : { rotate: [0, 12, -12, 0], scale: [1, 1.08, 1] }
          }
          transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
        >
          <Sparkles className="size-3.5" aria-hidden="true" />
        </motion.div>
      </div>

      <div className="max-w-[82%] rounded-2xl rounded-tl-md border border-emerald-200/80 bg-white/90 px-3.5 py-2.5 shadow-sm backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {[0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                className="size-1.5 rounded-full bg-primary"
                animate={
                  reducedMotion
                    ? { opacity: [0.4, 1, 0.4] }
                    : { y: [0, -4, 0], opacity: [0.45, 1, 0.45] }
                }
                transition={{
                  duration: 0.9,
                  repeat: Infinity,
                  delay: dot * 0.16,
                  ease: "easeInOut",
                }}
              />
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.span
              key={phraseIndex}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="text-xs font-medium text-emerald-900/80"
            >
              {THINKING_PHRASES[phraseIndex]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

function ProductSuggestionCard({
  product,
  onNavigate,
  reducedMotion,
}: {
  product: AiProductSuggestion;
  onNavigate: () => void;
  reducedMotion: boolean;
}) {
  return (
    <motion.div
      whileHover={reducedMotion ? undefined : { y: -1.5, scale: 1.008 }}
      whileTap={reducedMotion ? undefined : { scale: 0.99 }}
      transition={{ duration: 0.15 }}
    >
      <Link
        href={`/products/${product.id}`}
        onClick={onNavigate}
        className="group flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-white/95 p-2 shadow-[0_1px_4px_rgba(21,128,61,0.06)] transition-colors hover:border-primary/50 hover:bg-primary-soft/60"
      >
        <div className="size-11 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-surface">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.name}
              className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-primary/60">
              <ShoppingBasket className="size-4" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5">
            <p className="truncate text-xs font-semibold text-foreground group-hover:text-primary">
              {product.name}
            </p>
            <ArrowUpRight
              className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
              aria-hidden="true"
            />
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
            <span className="font-bold tabular-nums text-primary-hover">
              {formatCurrency(product.effectivePrice)}
            </span>
            {product.discountPercent > 0 ? (
              <span className="text-[10px] tabular-nums text-muted-foreground line-through">
                {formatCurrency(product.price)}
              </span>
            ) : null}
            <span className="text-muted-foreground">/ {product.unit}</span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[10px]">
            <span className="inline-flex min-w-0 items-center gap-1 truncate text-muted-foreground">
              <Store className="size-2.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{product.storeName}</span>
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-0.5 font-semibold",
                product.inStock
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-red-100 text-red-700",
              )}
            >
              {product.inStock ? `${product.stock} in stock` : "Out of stock"}
            </span>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}

export function GroceryAssistantWidget() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<ChatErrorState | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, messages, isLoading, error, prefersReducedMotion]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const sendMessage = useCallback(
    async (rawText: string, appendUserMessage = true) => {
      const trimmed = rawText.trim();
      if (!trimmed || isLoading) return;

      setError(null);
      setIsLoading(true);

      const historyPayload = messages.slice(-10).map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

      if (appendUserMessage) {
        const userMessage: ChatMessage = {
          id: createMessageId(),
          role: "user",
          content: trimmed,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, userMessage]);
        setInput("");
        if (textareaRef.current) {
          textareaRef.current.style.height = "auto";
        }
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const response = await apiRequest<AiChatResponse>("/ai/chat", {
          method: "POST",
          body: {
            message: trimmed,
            history: appendUserMessage
              ? historyPayload
              : historyPayload.slice(0, -1),
          },
          signal: controller.signal,
        });

        const assistantMessage: ChatMessage = {
          id: createMessageId(),
          role: "assistant",
          content: response.reply,
          products: response.products,
          timestamp: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, assistantMessage]);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const isRateLimit =
          err instanceof ApiError &&
          (err.status === 429 ||
            err.errorCode === "AI_RATE_LIMITED" ||
            err.errorCode === "RATE_LIMITED");
        setError({
          message: getErrorMessage(err),
          isRateLimit,
          retryText: trimmed,
        });
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsLoading(false);
      }
    },
    [isLoading, messages],
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendMessage(input);
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage(input);
    }
  };

  const handleTextareaChange = (value: string) => {
    setInput(value.slice(0, MAX_MESSAGE_LENGTH));
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(
        textareaRef.current.scrollHeight,
        108,
      )}px`;
    }
  };

  const handleClearChat = () => {
    abortControllerRef.current?.abort();
    setMessages([]);
    setError(null);
    setIsLoading(false);
    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.focus();
    }
  };

  return (
    <>
      {/* Chat Window */}
      <AnimatePresence>
        {isOpen ? (
          <motion.section
            key="greenora-ai-panel"
            role="dialog"
            aria-label="Greenora AI Grocery Shopping Assistant"
            aria-modal="false"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 18, scale: 0.94 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 14, scale: 0.95 }
            }
            transition={
              prefersReducedMotion
                ? { duration: 0.16 }
                : { type: "spring", stiffness: 360, damping: 30, mass: 0.8 }
            }
            style={{ transformOrigin: "bottom right" }}
            className={cn(
              "fixed z-50 flex flex-col overflow-hidden rounded-3xl border border-emerald-200/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28),0_8px_24px_-8px_rgba(21,128,61,0.18)]",
              "inset-x-3 bottom-20 h-[min(78dvh,640px)]",
              "sm:inset-x-auto sm:right-6 sm:bottom-24 sm:h-[min(74vh,640px)] sm:w-[410px]",
            )}
          >
            {/* Header */}
            <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-[#14532d] via-primary to-[#16a34a] px-4 py-3.5 text-white">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-8 -right-8 size-28 rounded-full bg-[#a3e635]/25 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 -left-6 size-24 rounded-full bg-emerald-300/20 blur-2xl"
              />

              <div className="relative flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 shadow-inner ring-1 ring-white/25 backdrop-blur-sm">
                    <Leaf
                      className="size-5 text-[#a3e635]"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-sm font-bold tracking-tight text-white">
                        Greenora AI Assistant
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-medium text-lime-200 ring-1 ring-white/20">
                        <span className="size-1.5 rounded-full bg-[#a3e635]" />
                        Live
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-emerald-100/90">
                      Smart grocery help &amp; real catalogue picks
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {messages.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleClearChat}
                      title="Clear conversation"
                      aria-label="Clear conversation"
                      className="flex size-8 items-center justify-center rounded-xl text-emerald-100 transition-colors hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Close assistant"
                    aria-label="Close AI assistant"
                    className="flex size-8 items-center justify-center rounded-xl text-emerald-100 transition-colors hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                  >
                    <X className="size-4.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Messages Area with Theme-Matched Botanical Background */}
            <div
              className="relative flex-1 overflow-y-auto px-4 py-4"
              style={{
                backgroundColor: "#f2fbf4",
                backgroundImage:
                  "radial-gradient(circle at 12% 10%, rgba(163, 230, 53, 0.22) 0%, transparent 42%), radial-gradient(circle at 90% 18%, rgba(21, 128, 61, 0.14) 0%, transparent 44%), radial-gradient(circle at 20% 92%, rgba(16, 185, 129, 0.14) 0%, transparent 45%), radial-gradient(rgba(21, 128, 61, 0.085) 1px, transparent 1px), linear-gradient(180deg, #f3fcf5 0%, #eaf7ee 52%, #f4fbf6 100%)",
                backgroundSize: "100% 100%, 100% 100%, 100% 100%, 18px 18px, 100% 100%",
              }}
            >
              <div className="space-y-3.5">
                {/* Welcome State */}
                {messages.length === 0 ? (
                  <motion.div
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4"
                  >
                    <div className="rounded-2xl border border-emerald-200/80 bg-white/88 p-4 shadow-sm backdrop-blur-sm">
                      <div className="flex items-start gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-soft to-emerald-100 text-primary ring-1 ring-emerald-200">
                          <Sparkles className="size-4.5" aria-hidden="true" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-foreground">
                            Hi! I&apos;m your Greenora shopping helper
                          </p>
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            Ask me for product recommendations, weekly shopping
                            lists, meal ingredients, unit guidance, or
                            alternatives — grounded in our live store catalogue.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="px-1 text-[11px] font-semibold tracking-wide text-emerald-900/70 uppercase">
                        Try asking
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {SUGGESTED_QUESTIONS.map((question, idx) => (
                          <motion.button
                            key={question}
                            type="button"
                            initial={
                              prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, y: 8 }
                            }
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.22,
                              delay: prefersReducedMotion ? 0 : idx * 0.045,
                              ease: [0.22, 1, 0.36, 1],
                            }}
                            whileHover={
                              prefersReducedMotion ? undefined : { y: -1, scale: 1.015 }
                            }
                            whileTap={
                              prefersReducedMotion ? undefined : { scale: 0.98 }
                            }
                            onClick={() => void sendMessage(question)}
                            className="rounded-xl border border-emerald-200/90 bg-white/90 px-3 py-1.5 text-left text-xs font-medium text-emerald-950 shadow-[0_1px_2px_rgba(21,128,61,0.06)] backdrop-blur-sm transition-colors hover:border-primary/60 hover:bg-primary-soft hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none"
                          >
                            {question}
                          </motion.button>
                        ))}
                      </div>
                    </div>
                  </motion.div>
                ) : null}

                {/* Message Thread */}
                <AnimatePresence initial={false}>
                  {messages.map((msg) => {
                    const isUser = msg.role === "user";
                    return (
                      <motion.div
                        key={msg.id}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 12, scale: 0.97 }
                        }
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{
                          duration: 0.24,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className={cn(
                          "flex gap-2.5",
                          isUser ? "justify-end" : "justify-start",
                        )}
                      >
                        {!isUser ? (
                          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-emerald-600 text-white shadow-sm ring-2 ring-white/80">
                            <Leaf
                              className="size-3.5 text-[#a3e635]"
                              aria-hidden="true"
                            />
                          </div>
                        ) : null}

                        <div
                          className={cn(
                            "max-w-[84%] space-y-2",
                            isUser ? "items-end" : "items-start",
                          )}
                        >
                          <div
                            className={cn(
                              "px-3.5 py-2.5 shadow-sm",
                              isUser
                                ? "rounded-2xl rounded-tr-md bg-gradient-to-br from-primary to-emerald-700 text-white"
                                : "rounded-2xl rounded-tl-md border border-emerald-200/80 bg-white/92 text-foreground backdrop-blur-sm",
                            )}
                          >
                            {isUser ? (
                              <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                                {msg.content}
                              </p>
                            ) : (
                              <FormattedMessage content={msg.content} />
                            )}
                            <p
                              className={cn(
                                "mt-1.5 text-[10px]",
                                isUser
                                  ? "text-right text-emerald-100/80"
                                  : "text-muted-foreground/80",
                              )}
                            >
                              {formatTime(msg.timestamp)}
                            </p>
                          </div>

                          {!isUser &&
                          msg.products &&
                          msg.products.length > 0 ? (
                            <div className="space-y-1.5">
                              <p className="px-0.5 text-[10px] font-semibold tracking-wide text-emerald-900/70 uppercase">
                                Matching Greenora products
                              </p>
                              <div className="space-y-1.5">
                                {msg.products.map((product) => (
                                  <ProductSuggestionCard
                                    key={product.id}
                                    product={product}
                                    onNavigate={() => setIsOpen(false)}
                                    reducedMotion={prefersReducedMotion}
                                  />
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                {/* Animated Thinking Indicator */}
                <AnimatePresence>
                  {isLoading ? (
                    <ThinkingIndicator
                      key="thinking-indicator"
                      reducedMotion={prefersReducedMotion}
                    />
                  ) : null}
                </AnimatePresence>

                {/* Error & Rate Limit Banner */}
                <AnimatePresence>
                  {error ? (
                    <motion.div
                      key="chat-error"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 8, scale: 0.98 }
                      }
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.2 }}
                      role="alert"
                      className={cn(
                        "flex items-start gap-2.5 rounded-2xl border p-3 text-xs shadow-sm backdrop-blur-sm",
                        error.isRateLimit
                          ? "border-amber-300/90 bg-amber-50/95 text-amber-950"
                          : "border-red-200/90 bg-red-50/95 text-red-900",
                      )}
                    >
                      {error.isRateLimit ? (
                        <Clock
                          className="mt-0.5 size-4 shrink-0 text-amber-600"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertCircle
                          className="mt-0.5 size-4 shrink-0 text-red-600"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="font-semibold">
                          {error.isRateLimit
                            ? "Usage limit reached"
                            : "Couldn't get a reply"}
                        </p>
                        <p className="leading-relaxed opacity-90">
                          {error.message}
                        </p>
                        <button
                          type="button"
                          onClick={() => void sendMessage(error.retryText, false)}
                          disabled={isLoading}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors",
                            error.isRateLimit
                              ? "bg-amber-200/80 text-amber-950 hover:bg-amber-200"
                              : "bg-red-100 text-red-900 hover:bg-red-200/80",
                          )}
                        >
                          <RotateCcw className="size-3" aria-hidden="true" />
                          Try again
                        </button>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>

                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSubmit}
              className="shrink-0 border-t border-emerald-200/80 bg-white/95 px-3.5 py-3 backdrop-blur-sm"
            >
              <div className="flex items-end gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/45 p-1.5 transition-colors focus-within:border-primary focus-within:bg-white focus-within:ring-2 focus-within:ring-primary/15">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => handleTextareaChange(e.target.value)}
                  onKeyDown={handleTextareaKeyDown}
                  rows={1}
                  placeholder="Ask about groceries, meals, or prices..."
                  aria-label="Ask Greenora AI Assistant"
                  disabled={isLoading}
                  className="max-h-[108px] min-h-[38px] flex-1 resize-none bg-transparent px-2.5 py-2 text-[13px] leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-60"
                />
                <motion.button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  aria-label="Send message"
                  whileHover={
                    prefersReducedMotion || isLoading || !input.trim()
                      ? undefined
                      : { scale: 1.05 }
                  }
                  whileTap={
                    prefersReducedMotion || isLoading || !input.trim()
                      ? undefined
                      : { scale: 0.94 }
                  }
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-emerald-700 text-white shadow-sm transition-opacity hover:from-primary-hover hover:to-emerald-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="size-4" aria-hidden="true" />
                </motion.button>
              </div>
              <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-muted-foreground">
                <span>Grounded in live Greenora products &amp; prices</span>
                {input.length >= 800 ? (
                  <span
                    className={cn(
                      "tabular-nums",
                      input.length >= MAX_MESSAGE_LENGTH
                        ? "font-semibold text-destructive"
                        : "",
                    )}
                  >
                    {input.length}/{MAX_MESSAGE_LENGTH}
                  </span>
                ) : (
                  <span className="hidden sm:inline">Enter to send</span>
                )}
              </div>
            </form>
          </motion.section>
        ) : null}
      </AnimatePresence>

      {/* Floating Launcher Button */}
      <div className="fixed right-4 bottom-4 z-50 sm:right-6 sm:bottom-6">
        {!isOpen && !prefersReducedMotion ? (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-primary/35"
            animate={{ scale: [1, 1.24, 1], opacity: [0.45, 0, 0.45] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
          />
        ) : null}

        <motion.button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-label={
            isOpen ? "Close Greenora AI Assistant" : "Open Greenora AI Assistant"
          }
          initial={prefersReducedMotion ? false : { scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.06, y: -2 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          transition={{ type: "spring", stiffness: 420, damping: 26 }}
          className="relative flex size-14 items-center justify-center rounded-full bg-gradient-to-br from-[#14532d] via-primary to-[#16a34a] text-white shadow-[0_10px_28px_-6px_rgba(21,128,61,0.55),0_4px_12px_rgba(15,23,42,0.18)] ring-2 ring-white/80 focus-visible:ring-4 focus-visible:ring-primary/40 focus-visible:outline-none sm:size-[58px]"
        >
          <AnimatePresence mode="wait" initial={false}>
            {isOpen ? (
              <motion.span
                key="close-icon"
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { rotate: -70, opacity: 0, scale: 0.7 }
                }
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { rotate: 70, opacity: 0, scale: 0.7 }
                }
                transition={{ duration: 0.18 }}
                className="flex items-center justify-center"
              >
                <X className="size-6" aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="open-icon"
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { rotate: 70, opacity: 0, scale: 0.7 }
                }
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { rotate: -70, opacity: 0, scale: 0.7 }
                }
                transition={{ duration: 0.18 }}
                className="relative flex items-center justify-center"
              >
                <Sparkles className="size-6 text-[#a3e635]" aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-[#a3e635] ring-2 ring-[#14532d]"
                />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    </>
  );
}
