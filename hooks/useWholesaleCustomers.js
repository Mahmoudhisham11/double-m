"use client";
import { useEffect, useState } from "react";
import {
  addDoc,
  collection,
  onSnapshot,
  query,
  where,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/app/firebase";

/**
 * عملاء فرع الجملة
 * wholesaleCustomers: { shop, name, phone, createdAt }
 */
export function useWholesaleCustomers(shop, enabled = true) {
  const [customers, setCustomers] = useState([]);

  useEffect(() => {
    if (!shop || !enabled) return;
    const unsub = onSnapshot(
      query(collection(db, "wholesaleCustomers"), where("shop", "==", shop)),
      (snap) => setCustomers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("Error fetching wholesale customers:", err)
    );
    return () => unsub();
  }, [shop, enabled]);

  return customers;
}

/**
 * التحصيلات اللي لسه ما دخلتش في تقفيلة (بتتحسب في كاش اليوم المفتوح)
 * customerPayments: { shop, customerId, customerName, amount, note, date, dayClosed, userName }
 */
export function useOpenCustomerPayments(shop, enabled = true) {
  const [payments, setPayments] = useState([]);

  useEffect(() => {
    if (!shop || !enabled) return;
    const unsub = onSnapshot(
      query(
        collection(db, "customerPayments"),
        where("shop", "==", shop),
        where("dayClosed", "==", false)
      ),
      (snap) => setPayments(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("Error fetching open customer payments:", err)
    );
    return () => unsub();
  }, [shop, enabled]);

  return payments;
}

// إيجاد عميل بالاسم أو إنشاؤه
export async function findOrCreateCustomer(shop, customers, name, phone) {
  const clean = (name || "").trim();
  const existing = customers.find(
    (c) => (c.name || "").trim().toLowerCase() === clean.toLowerCase()
  );
  if (existing) return { id: existing.id, name: existing.name, phone: existing.phone || phone || "" };

  const ref = await addDoc(collection(db, "wholesaleCustomers"), {
    shop,
    name: clean,
    phone: (phone || "").trim(),
    createdAt: Timestamp.now(),
  });
  return { id: ref.id, name: clean, phone: (phone || "").trim() };
}

// المبلغ اللي اتحصّل فعلاً من الفاتورة وقت البيع (الفواتير القديمة / القطاعي = الإجمالي كله)
export const invoicePaidAmount = (invoice) =>
  typeof invoice.paidAmount === "number" ? invoice.paidAmount : Number(invoice.total || 0);

// المتبقي على الفاتورة (ممكن يبقى بالسالب لو اترجع من الفاتورة بعد ما اتدفعت)
export const invoiceRemaining = (invoice) =>
  Number(invoice.total || 0) - invoicePaidAmount(invoice);
