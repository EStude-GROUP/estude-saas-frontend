/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImageOff, LoaderCircle, Maximize2, Minus, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

type Props = { src: string; alt: string; onRefresh?: () => Promise<string> };

export function QuestionImageViewer(props: Props) {
  // Each question/URL starts with its own loading, retry and zoom state.
  return <QuestionImage key={props.src} {...props} />;
}

function QuestionImage({ src, alt, onRefresh }: Props) {
  const [imageSrc, setImageSrc] = useState(src);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const automaticRetry = useRef(false);
  const refreshing = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function reload() {
    if (refreshing.current) return;
    refreshing.current = true;
    setLoading(true);
    setFailed(false);
    try {
      // Renew signed URLs through the authorized attempt endpoint.
      const next = onRefresh ? await onRefresh() : imageSrc;
      if (!next) throw new Error("Không có ảnh câu hỏi");
      if (!mounted.current) return;
      setImageSrc(next);
      setVersion((value) => value + 1);
    } catch {
      if (!mounted.current) return;
      setFailed(true);
      setLoading(false);
    } finally {
      refreshing.current = false;
    }
  }

  function imageError() {
    if (refreshing.current) return;
    if (onRefresh && !automaticRetry.current) {
      automaticRetry.current = true;
      void reload();
      return;
    }
    setLoading(false);
    setFailed(true);
  }

  const imageLoaded = useCallback((image: HTMLImageElement) => {
    setNaturalSize({ width: image.naturalWidth, height: image.naturalHeight });
    setLoading(false);
    setFailed(false);
  }, []);
  const checkCachedImage = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth > 0) imageLoaded(image);
  }, [imageLoaded]);
  const imageEvents = {
    onLoad: (event: React.SyntheticEvent<HTMLImageElement>) => imageLoaded(event.currentTarget),
    onError: imageError,
  };
  const failure = <div role="alert" className="flex h-[180px] flex-col items-center justify-center gap-2 p-4 text-center sm:h-[220px]">
    <ImageOff className="size-7 text-slate-400" />
    <p className="text-sm font-semibold text-slate-700">Chưa tải được ảnh câu hỏi</p>
    <p className="max-w-sm text-xs leading-5 text-slate-500">Kiểm tra kết nối rồi tải lại ảnh để đọc đầy đủ đề bài.</p>
    <Button variant="outline" size="sm" onClick={() => void reload()}><RotateCcw className="size-4" />Tải lại ảnh</Button>
  </div>;

  return <>
    <figure className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2">
        <figcaption className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          {loading ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
          {loading ? "Đang tải ảnh…" : "Ảnh câu hỏi"}
        </figcaption>
        <Button variant="ghost" size="sm" disabled={loading || failed} onClick={() => { setZoom(1); setExpanded(true); }}>
          <Maximize2 className="size-4" /><span>Xem lớn</span>
        </Button>
      </div>
      {failed ? failure : <Button variant="plain" disabled={loading} aria-label={`Xem lớn ${alt.toLowerCase()}`}
        onClick={() => { setZoom(1); setExpanded(true); }}
        className="relative flex h-[180px] max-h-[30dvh] w-full items-center justify-center overflow-hidden p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 sm:h-[220px] sm:p-3">
        <img key={version} ref={checkCachedImage} src={imageSrc} alt={alt} draggable={false} {...imageEvents}
          className={`block h-full max-h-full w-full max-w-full rounded-lg object-contain ${loading ? "invisible" : ""}`} />
        {loading ? <span role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-slate-50 text-sm text-slate-500"><LoaderCircle className="size-5 animate-spin" />Đang tải ảnh câu hỏi…</span> : null}
      </Button>}
    </figure>
    <Modal open={expanded} title={alt} onClose={() => setExpanded(false)} width="min-w-0 max-w-6xl" compact bodyClassName="min-w-0 !p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2">
        <p className="text-xs text-slate-500">Phóng to để đọc chi tiết, cuộn để di chuyển ảnh.</p>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" className="!size-9 !p-0" aria-label="Thu nhỏ ảnh" disabled={zoom <= 0.5 || failed} onClick={() => setZoom((value) => Math.max(0.5, value - 0.25))}><Minus className="size-4" /></Button>
          <span className="w-12 text-center text-xs font-bold tabular-nums text-slate-600">{Math.round(zoom * 100)}%</span>
          <Button variant="ghost" size="sm" className="!size-9 !p-0" aria-label="Phóng to ảnh" disabled={zoom >= 3 || failed} onClick={() => setZoom((value) => Math.min(3, value + 0.25))}><Plus className="size-4" /></Button>
          <Button variant="outline" size="sm" disabled={failed} onClick={() => setZoom(1)} className="ml-1"><RotateCcw className="size-3.5" />Vừa khung</Button>
        </div>
      </div>
      {failed ? failure : <ExpandedImage key={version} src={imageSrc} alt={alt} zoom={zoom} naturalSize={naturalSize} {...imageEvents} />}
    </Modal>
  </>;
}

function ExpandedImage({ src, alt, zoom, naturalSize, onLoad, onError }: {
  src: string; alt: string; zoom: number; naturalSize: { width: number; height: number };
  onLoad: React.ReactEventHandler<HTMLImageElement>; onError: React.ReactEventHandler<HTMLImageElement>;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => setSize({ width: element.clientWidth - 24, height: element.clientHeight - 24 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const scale = naturalSize.width && size.width
    ? Math.min(size.width / naturalSize.width, size.height / naturalSize.height, 1) * zoom : 1;
  const width = naturalSize.width ? naturalSize.width * scale : undefined;
  const height = naturalSize.height ? naturalSize.height * scale : undefined;
  return <div ref={viewport} className="h-[max(200px,calc(100dvh-220px))] min-w-0 max-w-full overflow-auto overscroll-contain rounded-b-2xl bg-slate-100">
    <div className="grid min-h-full min-w-full place-items-center p-3" style={{ width: width ? width + 24 : undefined, height: height ? height + 24 : undefined }}>
      <img src={src} alt={alt} draggable={false} onLoad={onLoad} onError={onError} style={{ width, height }} className="block max-w-none select-none rounded-lg bg-white object-contain shadow-sm" />
    </div>
  </div>;
}
