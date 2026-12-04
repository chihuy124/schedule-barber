/**
 * Builds a standard NAPAS VietQR (EMVCo) payload string, identical to the one
 * encoded by img.vietqr.io, so we can render a scannable QR fully on-device.
 *
 * Example (VCB 0123456789, 50.000đ, "KEN DEMO"):
 * 00020101021238540010A00000072701240006970436011001234567890208QRIBFTTA53037045405500005802VN62120808KEN DEMO63048CC6
 */

function tlv(id: string, value: string): string {
  return `${id}${String(value.length).padStart(2, "0")}${value}`;
}

/** CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) as required by EMVCo QR. */
function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** Bank apps only accept plain ASCII in the transfer memo. */
export function sanitizeTransferMemo(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/[^A-Za-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 25);
}

export function buildVietQrPayload(params: {
  bankBin: string;
  accountNo: string;
  amount?: number | null;
  addInfo?: string | null;
}): string {
  const bankBin = params.bankBin.replace(/\D/g, "");
  const accountNo = params.accountNo.replace(/\s+/g, "");
  const amount =
    params.amount && params.amount > 0 ? Math.round(params.amount) : null;
  const memo = params.addInfo ? sanitizeTransferMemo(params.addInfo) : "";

  const beneficiary = tlv("00", bankBin) + tlv("01", accountNo);
  const merchantAccount =
    tlv("00", "A000000727") + tlv("01", beneficiary) + tlv("02", "QRIBFTTA");

  let payload =
    tlv("00", "01") +
    tlv("01", amount ? "12" : "11") +
    tlv("38", merchantAccount) +
    tlv("53", "704") +
    (amount ? tlv("54", String(amount)) : "") +
    tlv("58", "VN") +
    (memo ? tlv("62", tlv("08", memo)) : "");

  payload += "6304";
  return payload + crc16Ccitt(payload);
}
