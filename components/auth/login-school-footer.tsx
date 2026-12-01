"use client";

import { MapPin, Megaphone, Phone } from "lucide-react";
import { useTenant } from "@/context/tenant-context";

// School contact line and a looping notice under the portal sign-in card.
// Text comes from the platform console and is rendered as plain text.
export function LoginSchoolFooter({ onCover }: { onCover: boolean }) {
  const tenant = useTenant();
  const address = tenant?.branding.address?.trim();
  const phone = tenant?.branding.phone?.trim();
  const notice = tenant?.branding.loginNotice?.trim();
  if (!address && !phone && !notice) return null;

  const muted = onCover ? "text-white/90" : "text-slate-600";
  // Keep reading speed roughly constant whatever the notice length.
  const duration = `${Math.max(18, Math.round((notice?.length ?? 0) * 0.28))}s`;

  return (
    <footer
      className={`w-full text-sm ${onCover ? "bg-slate-950/55 text-white backdrop-blur-sm" : "border-t border-slate-200 bg-slate-50"}`}
    >
      {address || phone ? (
        <div
          className={`mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-6 gap-y-1 px-4 py-3 text-center ${muted}`}
        >
          {address ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">Địa chỉ: </span>
              <span className="break-words">{address}</span>
            </span>
          ) : null}
          {phone ? (
            <a
              href={`tel:${phone.replace(/[^0-9+]/g, "")}`}
              className="inline-flex items-center gap-1.5 font-semibold hover:underline"
            >
              <Phone className="size-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">Số điện thoại: </span>
              {phone}
            </a>
          ) : null}
        </div>
      ) : null}
      {notice ? (
        <div
          className={`flex items-center gap-3 overflow-hidden py-2.5 pl-4 ${address || phone ? (onCover ? "border-t border-white/15" : "border-t border-slate-200") : ""} ${onCover ? "bg-brand-600/80" : "bg-brand-50 text-brand-800"}`}
        >
          <Megaphone className="size-4 shrink-0" aria-hidden="true" />
          <p className="sr-only">Thông báo: {notice}</p>
          <div
            className="login-ticker min-w-0 flex-1 overflow-hidden"
            aria-hidden="true"
          >
            <div
              className="login-ticker-track flex w-max font-medium"
              style={{ animationDuration: duration }}
            >
              <span className="whitespace-nowrap pr-16">{notice}</span>
              <span className="login-ticker-copy whitespace-nowrap pr-16">
                {notice}
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </footer>
  );
}
