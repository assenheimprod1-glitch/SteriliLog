"use client";

import { useEffect, useRef } from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Signature({ value, onChange, label, clear, placeholder }: {
  value: string; onChange: (value: string) => void; label: string; clear: string; placeholder: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pointer = useRef<number | null>(null);
  const last = useRef("");
  useEffect(() => {
    if (last.current === value) return;
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!node || !ctx) return;
    if (!value) { ctx.clearRect(0, 0, node.width, node.height); last.current = ""; return; }
    const image = new Image();
    let current = true;
    image.onload = () => {
      if (!current || pointer.current !== null || last.current === value) return;
      ctx.clearRect(0, 0, node.width, node.height);
      ctx.drawImage(image, 0, 0, node.width, node.height);
      last.current = value;
    };
    image.src = value;
    return () => { current = false; };
  }, [value]);

  function position(e: React.PointerEvent<HTMLCanvasElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    return [(e.clientX - bounds.left) * e.currentTarget.width / bounds.width, (e.clientY - bounds.top) * e.currentTarget.height / bounds.height] as const;
  }
  function finish(e: React.PointerEvent<HTMLCanvasElement>) {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    last.current = e.currentTarget.toDataURL("image/png");
    onChange(last.current);
  }
  return <div className="signature-block">
    <div className="signature-surface">
      {!value && <span aria-hidden="true">{placeholder}</span>}
      <canvas ref={canvas} width={640} height={240} aria-label={label}
        onPointerDown={e => {
          if (pointer.current !== null || e.button !== 0) return;
          const ctx = e.currentTarget.getContext("2d");
          if (!ctx) return;
          e.preventDefault();
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          const [x, y] = position(e);
          ctx.strokeStyle = "#172B29";
          ctx.lineWidth = 3.2;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 0.2, y + 0.2);
          ctx.stroke();
        }}
        onPointerMove={e => {
          if (pointer.current !== e.pointerId) return;
          const ctx = e.currentTarget.getContext("2d");
          if (!ctx) return;
          ctx.lineTo(...position(e));
          ctx.stroke();
        }}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
      />
    </div>
    <Button variant="outline" size="sm" onClick={() => {
      const node = canvas.current;
      if (node) node.getContext("2d")?.clearRect(0, 0, node.width, node.height);
      last.current = "";
      onChange("");
    }}><Eraser size={16} />{clear}</Button>
  </div>;
}
