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

const SUGGESTION_CHIP_CLASSES = [
  "from-fuchsia-600 via-purple-600 to-blue-600",
  "from-blue-600 via-sky-500 to-cyan-500",
  "from-cyan-500 via-teal-500 to-emerald-500",
  "from-purple-600 via-indigo-500 to-emerald-500",
  "from-fuchsia-600 via-blue-600 to-cyan-500",
] as const;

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
        <strong key={index} className="font-semibold text-white">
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
          "my-1.5 space-y-1 pl-4 text-[13px] leading-relaxed text-indigo-50",
          listType === "ul" ? "list-disc marker:text-cyan-300" : "list-decimal marker:font-medium marker:text-cyan-300",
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
          className="mt-2.5 mb-1 text-[13px] font-semibold text-cyan-300"
        >
          {renderInlineBold(headingMatch[1])}
        </p>,
      );
      return;
    }

    blocks.push(
      <p key={`p-${index}`} className="text-[13px] leading-relaxed text-indigo-50">
        {renderInlineBold(line)}
      </p>,
    );
  });

  flushList("end");

  return <div className="min-w-0 max-w-full space-y-1.5 break-words">{blocks}</div>;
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
      <div className="relative mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 via-purple-500 to-cyan-400 text-white shadow-[0_0_14px_rgba(168,85,247,0.7)] ring-2 ring-white/30">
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

      <div className="min-w-0 max-w-[82%] rounded-2xl rounded-tl-md border border-white/20 bg-gradient-to-r from-fuchsia-700 via-blue-700 to-cyan-600 px-3.5 py-2.5 text-white shadow-[0_0_24px_-6px_rgba(59,130,246,0.85)]">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            {[0, 1, 2].map((dot) => (
              <motion.span
                key={dot}
                className="size-1.5 rounded-full bg-white"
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
              className="text-xs font-medium text-white/90"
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
        className="group flex items-center gap-2.5 rounded-xl border border-white/15 bg-gradient-to-r from-[#1e0b45] via-[#121a4d] to-[#06303f] p-2 shadow-[0_2px_10px_rgba(2,6,23,0.4)] transition-colors hover:border-cyan-300/70 hover:from-[#2a1060] hover:via-[#16246a] hover:to-[#084657]"
      >
        <div className="size-11 shrink-0 overflow-hidden rounded-lg border border-white/20 bg-white/10">
          {product.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.imageUrl}
              alt={product.name}
              className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-cyan-300/80">
              <ShoppingBasket className="size-4" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5">
            <p className="truncate text-xs font-semibold text-white group-hover:text-cyan-300">
              {product.name}
            </p>
            <ArrowUpRight
              className="size-3.5 shrink-0 text-indigo-200/80 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-cyan-300"
              aria-hidden="true"
            />
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
            <span className="font-bold tabular-nums text-cyan-300">
              {formatCurrency(product.effectivePrice)}
            </span>
            {product.discountPercent > 0 ? (
              <span className="text-[10px] tabular-nums text-indigo-200/70 line-through">
                {formatCurrency(product.price)}
              </span>
            ) : null}
            <span className="text-indigo-200/80">/ {product.unit}</span>
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[10px]">
            <span className="inline-flex min-w-0 items-center gap-1 truncate text-indigo-200/80">
              <Store className="size-2.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{product.storeName}</span>
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-0.5 font-semibold",
                product.inStock
                  ? "bg-emerald-500 text-white"
                  : "bg-red-500 text-white",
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
              "fixed z-50 flex flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0b0620] shadow-[0_0_0_1px_rgba(168,85,247,0.25),0_0_50px_-10px_rgba(168,85,247,0.8),0_0_84px_-18px_rgba(34,211,238,0.65),0_0_110px_-26px_rgba(16,185,129,0.6),0_24px_64px_-16px_rgba(2,6,23,0.75)]",
              "inset-x-3 bottom-20 h-[min(78dvh,640px)]",
              "sm:inset-x-auto sm:right-6 sm:bottom-24 sm:h-[min(74vh,640px)] sm:w-[410px]",
            )}
          >
            {/* Header */}
            <div className="relative shrink-0 overflow-hidden bg-[#4c1d95] px-4 py-3.5 text-white">
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    "linear-gradient(120deg, #4c1d95 0%, #7c3aed 20%, #1d4ed8 42%, #06b6d4 64%, #059669 82%, #7c3aed 100%)",
                  backgroundSize: "300% 300%",
                }}
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        backgroundPosition: [
                          "0% 50%",
                          "100% 50%",
                          "0% 50%",
                        ],
                      }
                }
                transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -left-8 size-36 rounded-full bg-fuchsia-400/50 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -right-8 size-32 rounded-full bg-cyan-300/45 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-12 left-1/3 size-32 rounded-full bg-emerald-300/40 blur-3xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/10"
              />

              <div className="relative flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/20 shadow-[0_0_18px_rgba(34,211,238,0.5)] ring-1 ring-white/30 backdrop-blur-sm">
                    <Leaf
                      className="size-5 text-lime-300"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-sm font-bold tracking-tight text-white">
                        Greenora AI Assistant
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/30 px-1.5 py-0.5 text-[10px] font-medium text-cyan-100 ring-1 ring-white/25">
                        <span className="size-1.5 rounded-full bg-emerald-300" />
                        Live
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-cyan-100/90">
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
                      className="flex size-8 items-center justify-center rounded-xl text-indigo-100 transition-colors hover:bg-white/20 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    title="Close assistant"
                    aria-label="Close AI assistant"
                    className="flex size-8 items-center justify-center rounded-xl text-indigo-100 transition-colors hover:bg-white/20 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
                  >
                    <X className="size-4.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Messages Area with Gemini-Inspired Vibrant Aurora Background */}
            <div
              className="relative isolate min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-4"
              style={{
                backgroundColor: "#1a0b3d",
                backgroundImage:
                  "linear-gradient(135deg, #3b0764 0%, #312e81 24%, #1e3a8a 46%, #0e7490 70%, #065f46 100%)",
              }}
            >
              {/* Animated Gemini-style aurora glow behind opaque chat content. */}
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    "radial-gradient(ellipse at 12% 10%, rgba(217, 70, 239, 0.58) 0%, rgba(168, 85, 247, 0.3) 26%, transparent 58%), radial-gradient(ellipse at 90% 12%, rgba(59, 130, 246, 0.62) 0%, rgba(37, 99, 235, 0.32) 28%, transparent 60%), radial-gradient(ellipse at 85% 84%, rgba(34, 211, 238, 0.58) 0%, rgba(6, 182, 212, 0.3) 28%, transparent 58%), radial-gradient(ellipse at 12% 90%, rgba(16, 185, 129, 0.58) 0%, rgba(5, 150, 105, 0.28) 30%, transparent 60%), radial-gradient(ellipse at 50% 48%, rgba(139, 92, 246, 0.3) 0%, transparent 55%)",
                  backgroundSize: "200% 200%",
                  filter: "blur(14px)",
                }}
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        backgroundPosition: [
                          "0% 0%",
                          "100% 35%",
                          "55% 100%",
                          "0% 0%",
                        ],
                      }
                }
                transition={{
                  duration: 16,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute -top-16 -left-10 size-48 rounded-full bg-fuchsia-500/50 blur-3xl mix-blend-screen"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        x: [0, 40, -10, 0],
                        y: [0, 26, 44, 0],
                        scale: [1, 1.2, 0.92, 1],
                      }
                }
                transition={{
                  duration: 14,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute top-10 -right-12 size-52 rounded-full bg-blue-500/55 blur-3xl mix-blend-screen"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        x: [0, -36, 12, 0],
                        y: [0, 38, -16, 0],
                        scale: [1, 0.9, 1.18, 1],
                      }
                }
                transition={{
                  duration: 16,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 -left-12 size-52 rounded-full bg-emerald-500/45 blur-3xl mix-blend-screen"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        x: [0, 46, 10, 0],
                        y: [0, -30, 12, 0],
                        scale: [1, 1.15, 0.9, 1],
                      }
                }
                transition={{
                  duration: 18,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 bottom-4 size-48 rounded-full bg-cyan-400/50 blur-3xl mix-blend-screen"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : {
                        x: [0, -40, -6, 0],
                        y: [0, -28, 16, 0],
                        scale: [1, 0.92, 1.16, 1],
                      }
                }
                transition={{
                  duration: 15,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 opacity-[0.10]"
                style={{
                  backgroundImage:
                    "radial-gradient(rgba(255, 255, 255, 0.7) 0.7px, transparent 0.7px)",
                  backgroundSize: "18px 18px",
                }}
              />
              <div className="relative z-10 min-w-0 max-w-full space-y-3.5">
                {/* Welcome State */}
                {messages.length === 0 ? (
                  <motion.div
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4"
                  >
                    <div className="rounded-2xl border border-white/20 bg-gradient-to-br from-fuchsia-700 via-blue-700 to-emerald-700 p-4 text-white shadow-[0_10px_30px_-12px_rgba(2,6,23,0.8)]">
                      <div className="flex items-start gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white shadow-[0_0_18px_rgba(34,211,238,0.4)] ring-1 ring-white/30">
                          <Sparkles
                            className="size-4.5 text-cyan-200"
                            aria-hidden="true"
                          />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-white">
                            Hi! I&apos;m your Greenora shopping helper
                          </p>
                          <p className="text-xs leading-relaxed text-indigo-100/90">
                            Ask me for product recommendations, weekly shopping
                            lists, meal ingredients, unit guidance, or
                            alternatives — grounded in our live store catalogue.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="px-1 text-[11px] font-semibold tracking-wide text-cyan-200 uppercase">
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
                            className={cn(
                              "max-w-full rounded-xl border border-white/25 bg-gradient-to-r px-3 py-1.5 text-left text-xs font-semibold break-words text-white shadow-[0_4px_14px_-4px_rgba(2,6,23,0.65)] transition-all hover:brightness-110 focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:outline-none",
                              SUGGESTION_CHIP_CLASSES[
                                idx % SUGGESTION_CHIP_CLASSES.length
                              ],
                            )}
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
                          "flex min-w-0 max-w-full gap-2.5",
                          isUser ? "justify-end" : "justify-start",
                        )}
                      >
                        {!isUser ? (
                          <div className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 via-blue-500 to-cyan-400 text-white shadow-[0_0_14px_rgba(34,211,238,0.6)] ring-2 ring-white/30">
                            <Leaf
                              className="size-3.5 text-white"
                              aria-hidden="true"
                            />
                          </div>
                        ) : null}

                        <div
                          className={cn(
                            "min-w-0 max-w-[84%] space-y-2",
                            isUser ? "items-end" : "items-start",
                          )}
                        >
                          <div
                            className={cn(
                              "min-w-0 max-w-full px-3.5 py-2.5 shadow-sm",
                              isUser
                                ? "rounded-2xl rounded-tr-md bg-gradient-to-br from-fuchsia-600 via-purple-600 to-blue-600 text-white shadow-[0_8px_24px_-10px_rgba(217,70,239,0.85)]"
                                : "rounded-2xl rounded-tl-md border border-white/15 bg-gradient-to-br from-[#1b0b3b] via-[#141b4d] to-[#082f3a] text-indigo-50 shadow-[0_8px_24px_-12px_rgba(2,6,23,0.85)]",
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
                                  ? "text-right text-cyan-100/80"
                                  : "text-indigo-200/70",
                              )}
                            >
                              {formatTime(msg.timestamp)}
                            </p>
                          </div>

                          {!isUser &&
                          msg.products &&
                          msg.products.length > 0 ? (
                            <div className="space-y-1.5">
                              <p className="px-0.5 text-[10px] font-semibold tracking-wide text-cyan-200/90 uppercase">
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
                        "flex items-start gap-2.5 rounded-2xl border p-3 text-xs shadow-sm",
                        error.isRateLimit
                          ? "border-amber-300/40 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 text-white shadow-[0_8px_24px_-10px_rgba(245,158,11,0.85)]"
                          : "border-rose-300/40 bg-gradient-to-r from-rose-700 via-red-600 to-rose-700 text-white shadow-[0_8px_24px_-10px_rgba(225,29,72,0.85)]",
                      )}
                    >
                      {error.isRateLimit ? (
                        <Clock
                          className="mt-0.5 size-4 shrink-0 text-amber-100"
                          aria-hidden="true"
                        />
                      ) : (
                        <AlertCircle
                          className="mt-0.5 size-4 shrink-0 text-white"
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
                              ? "bg-white/20 text-white hover:bg-white/30"
                              : "bg-white/20 text-white hover:bg-white/30",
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
              className="shrink-0 border-t border-white/15 bg-gradient-to-r from-[#1a0b3b] via-[#0c1a4d] to-[#06343a] px-3.5 py-3"
            >
              <div className="flex items-end gap-2 rounded-2xl border border-white/20 bg-[#120a35] p-1.5 transition-colors focus-within:border-cyan-400/80 focus-within:bg-[#170d42] focus-within:ring-2 focus-within:ring-cyan-400/25">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => handleTextareaChange(e.target.value)}
                  onKeyDown={handleTextareaKeyDown}
                  rows={1}
                  placeholder="Ask about groceries, meals, or prices..."
                  aria-label="Ask Greenora AI Assistant"
                  disabled={isLoading}
                  className="max-h-[108px] min-h-[38px] min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2 text-[13px] leading-snug text-white placeholder:text-indigo-200/60 focus:outline-none disabled:opacity-60"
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
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 via-blue-500 to-cyan-400 text-white shadow-[0_0_18px_-4px_rgba(59,130,246,0.85)] transition-opacity hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="size-4" aria-hidden="true" />
                </motion.button>
              </div>
              <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-indigo-200/75">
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
      <div className="fixed right-5 bottom-5 z-50 sm:right-8 sm:bottom-8">
        {!isOpen && !prefersReducedMotion ? (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-fuchsia-500/50"
            animate={{ scale: [1, 1.28, 1], opacity: [0.55, 0, 0.55] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
          />
        ) : null}

        <AnimatePresence>
          {!isOpen ? (
            <motion.span
              key="ai-launcher-label"
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: 10, scale: 0.9 }
              }
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, x: 8, scale: 0.92 }
              }
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-none absolute top-1/2 right-full mr-3 -translate-y-1/2"
            >
              <motion.span
                animate={prefersReducedMotion ? undefined : { y: [0, -3, 0] }}
                transition={{
                  duration: 2.4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className="relative inline-flex items-center gap-1.5 overflow-hidden rounded-full px-3 py-1.5 text-[11px] font-bold whitespace-nowrap text-white shadow-[0_0_22px_rgba(168,85,247,0.65),0_0_34px_rgba(34,211,238,0.35)] ring-1 ring-white/30"
              >
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    backgroundImage:
                      "linear-gradient(90deg, #c026d3, #7c3aed, #2563eb, #06b6d4, #10b981, #c026d3)",
                    backgroundSize: "250% 100%",
                  }}
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : {
                          backgroundPosition: [
                            "0% 50%",
                            "100% 50%",
                            "0% 50%",
                          ],
                        }
                  }
                  transition={{
                    duration: 4.5,
                    repeat: Infinity,
                    ease: "linear",
                  }}
                />
                <Sparkles
                  className="relative size-3 text-lime-200"
                  aria-hidden="true"
                />
                <span className="relative">Ask Greenora AI</span>
              </motion.span>
            </motion.span>
          ) : null}
        </AnimatePresence>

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
          className="relative flex size-14 items-center justify-center rounded-full bg-[#7c3aed] text-white shadow-[0_10px_30px_-6px_rgba(168,85,247,0.75),0_6px_18px_-6px_rgba(34,211,238,0.55)] ring-2 ring-white/60 focus-visible:ring-4 focus-visible:ring-cyan-300/60 focus-visible:outline-none sm:size-[58px]"
        >
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              backgroundImage:
                "linear-gradient(135deg, #c026d3, #7c3aed, #2563eb, #06b6d4, #10b981, #c026d3)",
              backgroundSize: "250% 250%",
            }}
            animate={
              prefersReducedMotion
                ? undefined
                : {
                    backgroundPosition: ["0% 50%", "100% 50%", "0% 50%"],
                  }
            }
            transition={{ duration: 6, repeat: Infinity, ease: "linear" }}
          />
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
                className="relative z-10 flex items-center justify-center"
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
                className="relative z-10 flex items-center justify-center"
              >
                <Sparkles className="size-6 text-lime-200" aria-hidden="true" />
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-cyan-300 ring-2 ring-[#4c1d95]"
                />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      </div>
    </>
  );
}