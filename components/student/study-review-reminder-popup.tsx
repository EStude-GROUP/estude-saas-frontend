"use client";

import { useEffect, useRef, useState } from "react";
import { BellRing, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { PortalNotification } from "@/types/engagement";

const isReviewReminder = (item: PortalNotification) =>
  item.title.startsWith("Nhắc ôn tập:");

export function StudyReviewReminderPopup({
  studentId,
  notifications,
  onStartReview,
}: {
  studentId: string;
  notifications: PortalNotification[];
  onStartReview: (item: PortalNotification) => Promise<void>;
}) {
  const [current, setCurrent] = useState<PortalNotification | null>(null);
  const [starting, setStarting] = useState(false);
  const shown = useRef(false);

  useEffect(() => {
    if (shown.current) return;
    const storageKey = `estude:review-reminder-shown:${studentId}`;
    try {
      if (sessionStorage.getItem(storageKey) === "1") return;
    } catch {
      // The in-memory guard still prevents a queue when storage is unavailable.
    }
    const next = notifications.find((item) => {
      if (item.readAt || !isReviewReminder(item)) return false;
      try {
        return sessionStorage.getItem(`estude:review-reminder-dismissed:${item.id}`) !== "1";
      } catch {
        return true;
      }
    });
    if (!next) return;
    // Consume this session's popup on display, including when navigating away.
    shown.current = true;
    try {
      sessionStorage.setItem(storageKey, "1");
    } catch {
      // Do not block the student when browser storage is disabled.
    }
    setCurrent(next);
  }, [notifications, studentId]);

  function dismiss() {
    setCurrent(null);
  }

  async function startReview() {
    if (!current) return;
    setStarting(true);
    try {
      await onStartReview(current);
      setCurrent(null);
    } finally {
      setStarting(false);
    }
  }

  return (
    <Modal
      open={current !== null}
      title={current?.title ?? "Nhắc ôn tập"}
      description="Một lời nhắc theo tiến độ ôn tập gần đây của bạn."
      onClose={dismiss}
      footer={(
        <>
          <Button variant="outline" onClick={dismiss}>Để sau</Button>
          <Button disabled={starting} onClick={() => void startReview()}>
            <BookOpen className="size-4" /> {starting ? "Đang mở" : "Ôn ngay"}
          </Button>
        </>
      )}
    >
      <div className="rounded-xl bg-brand-50 p-4 text-sm leading-6 text-slate-700">
        <BellRing className="mb-2 size-5 text-brand-600" />
        <p>{current?.message}</p>
      </div>
    </Modal>
  );
}
