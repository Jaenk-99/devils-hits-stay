"use client";

import { useState } from "react";
import { trackAnalyticsEvent } from "@/lib/firebase";
import { useLocale } from "@/lib/i18n";

interface ContactModalProps {
  open: boolean;
  email: string;
  onClose: () => void;
}

type InquiryCategory = "bug" | "suggestion" | "other";

const CATEGORY_OPTIONS: ReadonlyArray<{
  key: InquiryCategory;
  ko: string;
  en: string;
}> = [
  { key: "bug", ko: "버그 제보", en: "Bug Report" },
  { key: "suggestion", ko: "개선 제안", en: "Suggestion" },
  { key: "other", ko: "기타 문의", en: "General" },
];

export function ContactModal({ open, email, onClose }: ContactModalProps) {
  const { isEn } = useLocale();
  const [category, setCategory] = useState<InquiryCategory>("suggestion");
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const selectedCategory =
    CATEGORY_OPTIONS.find((item) => item.key === category) ??
    CATEGORY_OPTIONS[0];
  const categoryLabel = isEn ? selectedCategory.en : selectedCategory.ko;
  const subject = `[Devil's Hits Stay] [${categoryLabel}]`;
  const trimmedMessage = message.trim();
  const body = trimmedMessage
    ? trimmedMessage
    : isEn
      ? "Please describe your inquiry or feedback here:\n\n"
      : "문의 또는 제보하실 내용을 자유롭게 작성해 주세요:\n\n";

  const mailtoHref = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const gmailHref = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
      trackAnalyticsEvent("contact_email_copy");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // 클립보드 권한이 막힌 환경 무시
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-red-500/30 bg-[#12080a] p-6 text-left shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-red-400">
              CONTACT
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-white">
              {isEn ? "Contact & Feedback" : "문의하기"}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {isEn
                ? "Report bugs, share ideas, or send any questions."
                : "버그 제보, 기능 제안, 기타 문의 사항을 보내주세요."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/10"
          >
            {isEn ? "Close" : "닫기"}
          </button>
        </div>

        {/* 수신 이메일 주소 + 복사 버튼 */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/55 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold text-zinc-400">
              {isEn ? "Email Address" : "문의 이메일"}
            </p>
            <p className="truncate font-mono text-xs font-bold text-white sm:text-sm">
              {email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            className="shrink-0 rounded-xl border border-red-500/35 bg-red-600/20 px-3 py-1.5 text-xs font-bold text-red-200 transition hover:bg-red-600/35"
          >
            {copied
              ? isEn
                ? "Copied!"
                : "복사됨!"
              : isEn
                ? "Copy"
                : "주소 복사"}
          </button>
        </div>

        {/* 문의 유형 선택 */}
        <div className="mt-4">
          <p className="text-xs font-semibold text-zinc-300">
            {isEn ? "Category" : "문의 유형"}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {CATEGORY_OPTIONS.map((item) => {
              const active = category === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setCategory(item.key)}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    active
                      ? "bg-red-600 text-white shadow"
                      : "border border-white/10 bg-black/45 text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  {isEn ? item.en : item.ko}
                </button>
              );
            })}
          </div>
        </div>

        {/* 선택적 내용 미리 작성 */}
        <div className="mt-4">
          <label
            htmlFor="contact-message-input"
            className="block text-xs font-semibold text-zinc-300"
          >
            {isEn ? "Message (Optional)" : "문의 내용 (선택)"}
          </label>
          <textarea
            id="contact-message-input"
            rows={4}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              isEn
                ? "Write a brief message here to pre-fill your email..."
                : "미리 입력해 두면 메일 작성 화면에 자동으로 채워집니다..."
            }
            className="mt-2 w-full resize-none rounded-2xl border border-white/15 bg-black/60 px-3.5 py-2.5 text-xs leading-5 text-white placeholder:text-zinc-500 outline-none focus:border-red-500"
          />
        </div>

        {/* 메일 발송 버튼 2종 (기본 메일 앱 + Gmail 웹) */}
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <a
            href={mailtoHref}
            onClick={() =>
              trackAnalyticsEvent("contact_mailto_click", { category })
            }
            className="flex items-center justify-center rounded-xl bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white shadow transition hover:bg-red-500"
          >
            {isEn ? "Open Mail App" : "메일 앱으로 보내기"}
          </a>
          <a
            href={gmailHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackAnalyticsEvent("contact_gmail_click", { category })
            }
            className="flex items-center justify-center rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/15"
          >
            {isEn ? "Compose in Gmail" : "Gmail 웹으로 보내기"}
          </a>
        </div>
      </div>
    </div>
  );
}
