"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, Megaphone, Phone } from "lucide-react";
import { useTenant } from "@/context/tenant-context";

const TICKER_PX_PER_SECOND = 70;

// School contact card (bottom-left) and a looping notice under the portal sign-in card.
// Text comes from the platform console and is rendered as plain text.
export function LoginSchoolFooter({ onCover }: { onCover: boolean }) {
  const tenant = useTenant();
  const track = useRef<HTMLSpanElement>(null);
  const [duration, setDuration] = useState("20s");
  const address = tenant?.branding.address?.trim();
  const phone = tenant?.branding.phone?.trim();
  const notice = tenant?.branding.loginNotice?.trim();

  // Constant reading speed: the track spans ticker width + notice width.
  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const update = () =>
      setDuration(`${Math.max(8, node.offsetWidth / TICKER_PX_PER_SECOND)}s`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [notice]);

  if (!address && !phone && !notice) return null;

  return (
    <footer className="w-full text-sm">
      {address || phone ? (
        <div className="px-4 pb-4 sm:px-6">
          <address
            className={`inline-flex max-w-sm flex-col gap-1.5 rounded-xl px-4 py-3 not-italic shadow-lg ${onCover ? "bg-slate-950/60 text-white/90 shadow-slate-950/20 backdrop-blur-sm" : "border border-slate-200 bg-slate-50 text-slate-600 shadow-slate-900/[0.04]"}`}
          >
            {address ? (
              <span className="flex min-w-0 items-start gap-2">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="sr-only">Địa chỉ: </span>
                <span className="break-words">{address}</span>
              </span>
            ) : null}
            {phone ? (
              <a
                href={`tel:${phone.replace(/[^0-9+]/g, "")}`}
                className="inline-flex items-center gap-2 font-semibold hover:underline"
              >
                <Phone className="size-4 shrink-0" aria-hidden="true" />
                <span className="sr-only">Số điện thoại: </span>
                {phone}
              </a>
            ) : null}
          </address>
        </div>
      ) : null}
      {notice ? (
        <div
          className={`flex items-center gap-3 overflow-hidden py-2.5 pl-4 ${onCover ? "bg-brand-600/80" : "bg-brand-50 text-brand-800"}`}
        >
          <Megaphone className="size-4 shrink-0" aria-hidden="true" />
          <p className="sr-only">Thông báo: {notice}</p>
          <div
            className="login-ticker min-w-0 flex-1 overflow-hidden"
            aria-hidden="true"
          >
            <span
              ref={track}
              className="login-ticker-track inline-block whitespace-nowrap font-medium"
              style={{ animationDuration: duration }}
            >
              {notice}
            </span>
          </div>
        </div>
      ) : null}
    </footer>
  );
}
