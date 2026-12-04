import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { mapBookingWithDetails, mapHairRecord } from "@/lib/queries";
import type { AdminBookingDetailResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        { error: "ID lịch hẹn không hợp lệ." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const bookingRes = await db.execute({
      sql: `SELECT b.*, c.name as customer_name, c.phone as customer_phone,
                   br.name as barber_name, br.title as barber_title
            FROM bookings b
            JOIN customers c ON c.id = b.customer_id
            JOIN barbers br ON br.id = b.barber_id
            WHERE b.id = ?`,
      args: [id],
    });

    if (!bookingRes.rows[0]) {
      return NextResponse.json(
        { error: "Không tìm thấy lịch hẹn này." },
        { status: 404 }
      );
    }

    const booking = mapBookingWithDetails(bookingRes.rows[0]);

    const [customerRes, historyRes, hairRes, statsRes] = await Promise.all([
      db.execute({
        sql: "SELECT id, name, phone, notes, created_at FROM customers WHERE id = ?",
        args: [booking.customer_id],
      }),
      db.execute({
        sql: `SELECT b.*, c.name as customer_name, c.phone as customer_phone,
                     br.name as barber_name, br.title as barber_title
              FROM bookings b
              JOIN customers c ON c.id = b.customer_id
              JOIN barbers br ON br.id = b.barber_id
              WHERE b.customer_id = ? AND b.id != ?
              ORDER BY b.date DESC, b.start_time DESC
              LIMIT 8`,
        args: [booking.customer_id, booking.id],
      }),
      db.execute({
        sql: `SELECT hr.*, br.name as barber_name
              FROM hair_records hr
              LEFT JOIN barbers br ON br.id = hr.barber_id
              WHERE hr.customer_id = ?
              ORDER BY hr.cut_date DESC, hr.id DESC`,
        args: [booking.customer_id],
      }),
      db.execute({
        sql: `SELECT
                COUNT(*) as total_bookings,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_count,
                SUM(CASE WHEN status = 'no_show' THEN 1 ELSE 0 END) as no_show_count,
                SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_count,
                SUM(CASE WHEN payment_status = 'paid' THEN total_price ELSE 0 END) as total_spent,
                MIN(date) as first_visit_date
              FROM bookings
              WHERE customer_id = ?`,
        args: [booking.customer_id],
      }),
    ]);

    const allHairRecords = hairRes.rows.map(mapHairRecord);
    const bookingHairRecords = allHairRecords.filter(
      (r) => r.booking_id === booking.id
    );
    const latestOtherHairRecord =
      allHairRecords.find((r) => r.booking_id !== booking.id) ?? null;

    const cRow = customerRes.rows[0];
    const sRow = statsRes.rows[0];

    const response: AdminBookingDetailResponse = {
      booking,
      customer: {
        id: Number(cRow?.id ?? booking.customer_id),
        name: String(cRow?.name ?? booking.customer_name),
        phone: String(cRow?.phone ?? booking.customer_phone),
        notes: cRow?.notes ? String(cRow.notes) : null,
        created_at: String(cRow?.created_at ?? booking.created_at),
      },
      stats: {
        total_bookings: Number(sRow?.total_bookings ?? 0),
        completed_count: Number(sRow?.completed_count ?? 0),
        no_show_count: Number(sRow?.no_show_count ?? 0),
        cancelled_count: Number(sRow?.cancelled_count ?? 0),
        total_spent: Number(sRow?.total_spent ?? 0),
        first_visit_date: sRow?.first_visit_date
          ? String(sRow.first_visit_date)
          : null,
        hair_record_count: allHairRecords.length,
      },
      booking_hair_records: bookingHairRecords,
      latest_other_hair_record: latestOtherHairRecord,
      recent_bookings: historyRes.rows.map(mapBookingWithDetails),
    };

    return NextResponse.json(response, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("GET /api/admin/bookings/[id] error:", error);
    return NextResponse.json(
      { error: "Không thể tải chi tiết lịch hẹn." },
      { status: 500 }
    );
  }
}
