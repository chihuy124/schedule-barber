import QRCode from "qrcode";
import { buildVietQrPayload, sanitizeTransferMemo } from "@/lib/vietqr-payload";

/**
 * Mobile-safe QR download helpers.
 *
 * Why not just draw img.vietqr.io onto a canvas? That endpoint returns an SVG with
 * embedded images, which iOS Safari refuses to export from <canvas> (tainted canvas),
 * so the old flow fell back to opening a new tab and saved a blank frame.
 * Instead we generate the exact same NAPAS VietQR payload locally and render it to PNG.
 */

const FONT_STACK =
  '"Be Vietnam Pro", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const iPadOs =
    /Macintosh/.test(ua) &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1;
  return /iPhone|iPad|iPod|Android/i.test(ua) || iPadOs;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("PNG export failed"))),
      "image/png"
    );
  });
}

function triggerAnchorDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export type SaveImageResult = "shared" | "downloaded" | "cancelled";

/**
 * On phones: opens the native share sheet so the user can tap "Lưu hình ảnh"
 * (saves straight into Photos/Gallery). On desktop: normal file download.
 */
export async function saveImageBlob(
  blob: Blob,
  filename: string,
  title = "Mã QR chuyển khoản"
): Promise<SaveImageResult> {
  const safeName = filename.endsWith(".png") ? filename : `${filename}.png`;

  if (isMobileDevice() && typeof File !== "undefined") {
    const file = new File([blob], safeName, { type: "image/png" });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    if (nav.canShare && nav.canShare({ files: [file] }) && nav.share) {
      try {
        await nav.share({ files: [file], title });
        return "shared";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return "cancelled";
        }
        // NotAllowedError etc. -> fall through to regular download
      }
    }
  }

  triggerAnchorDownload(blob, safeName);
  return "downloaded";
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Không thể tải ảnh mã QR."));
    img.src = src;
  });
}

/** Renders a clean, scannable VietQR card (QR + bank info) as a PNG blob. */
export async function renderVietQrCardPng(params: {
  bankBin: string;
  accountNo: string;
  accountName?: string | null;
  bankName?: string | null;
  amount?: number | null;
  addInfo?: string | null;
  shopName?: string | null;
}): Promise<Blob> {
  const payload = buildVietQrPayload({
    bankBin: params.bankBin,
    accountNo: params.accountNo,
    amount: params.amount,
    addInfo: params.addInfo,
  });

  const W = 1080;
  const qrSize = 760;
  const hasAmount = Boolean(params.amount && params.amount > 0);
  const memo = params.addInfo ? sanitizeTransferMemo(params.addInfo) : "";

  const infoLines: Array<{ label: string; value: string; strong?: boolean }> =
    [];
  if (params.bankName) infoLines.push({ label: "Ngân hàng", value: params.bankName });
  infoLines.push({ label: "Số tài khoản", value: params.accountNo, strong: true });
  if (params.accountName)
    infoLines.push({ label: "Chủ tài khoản", value: params.accountName.toUpperCase() });
  if (hasAmount)
    infoLines.push({
      label: "Số tiền",
      value: `${Math.round(params.amount as number).toLocaleString("vi-VN")}đ`,
      strong: true,
    });
  if (memo) infoLines.push({ label: "Nội dung CK", value: memo, strong: true });

  const headerH = 150;
  const qrTop = headerH + 20;
  const infoTop = qrTop + qrSize + 50;
  const lineH = 64;
  const H = infoTop + infoLines.length * lineH + 90;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  // Background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  // Header band (Dark Classic)
  ctx.fillStyle = "#0c0c0e";
  ctx.fillRect(0, 0, W, headerH);
  ctx.fillStyle = "#c8a253";
  ctx.fillRect(0, headerH - 6, W, 6);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#e2c179";
  ctx.font = `700 46px ${FONT_STACK}`;
  ctx.fillText((params.shopName || "Ken Barbershop").toUpperCase(), W / 2, 62);
  ctx.fillStyle = "#f4f1ea";
  ctx.font = `500 28px ${FONT_STACK}`;
  ctx.fillText("Quét mã bằng app Ngân hàng / MoMo / ZaloPay", W / 2, 110);

  // QR code (rendered from the official VietQR payload)
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, payload, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: qrSize,
    color: { dark: "#111111", light: "#ffffff" },
  });
  const qrX = (W - qrSize) / 2;
  ctx.strokeStyle = "#e5e1d6";
  ctx.lineWidth = 3;
  roundRect(ctx, qrX - 14, qrTop - 14, qrSize + 28, qrSize + 28, 28);
  ctx.stroke();
  ctx.drawImage(qrCanvas, qrX, qrTop, qrSize, qrSize);

  // Info rows
  const left = 110;
  const right = W - 110;
  infoLines.forEach((line, i) => {
    const y = infoTop + i * lineH;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "#7a7468";
    ctx.font = `500 30px ${FONT_STACK}`;
    ctx.fillText(line.label, left, y);
    ctx.textAlign = "right";
    ctx.fillStyle = line.strong ? "#111111" : "#2b2b2b";
    ctx.font = `${line.strong ? 700 : 600} 32px ${FONT_STACK}`;
    ctx.fillText(line.value, right, y, right - left - 260);
    if (i < infoLines.length - 1) {
      ctx.strokeStyle = "#efece4";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(left, y + lineH / 2);
      ctx.lineTo(right, y + lineH / 2);
      ctx.stroke();
    }
  });

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "#9b7934";
  ctx.font = `500 26px ${FONT_STACK}`;
  ctx.fillText("VietQR · NAPAS 247", W / 2, H - 45);

  return canvasToPngBlob(canvas);
}

/** Converts an uploaded static QR (data URL or same-origin path) to a PNG blob. */
export async function renderStaticQrPng(src: string): Promise<Blob> {
  const img = await loadImage(src);
  const naturalW = img.naturalWidth || 720;
  const naturalH = img.naturalHeight || 720;
  const scale = Math.min(2, Math.max(1, 1080 / Math.max(naturalW, naturalH)));
  const drawW = Math.round(naturalW * scale);
  const drawH = Math.round(naturalH * scale);
  const pad = Math.round(Math.min(drawW, drawH) * 0.05);

  const canvas = document.createElement("canvas");
  canvas.width = drawW + pad * 2;
  canvas.height = drawH + pad * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, pad, pad, drawW, drawH);
  return canvasToPngBlob(canvas);
}
