"use client";
import styles from "./styles.module.css";
import { FaBookmark } from "react-icons/fa";

export default function CartSummary({
  subtotal,
  profit,
  finalTotal,
  appliedDiscount,
  onOpenClientModal,
  onSuspendInvoice,
  isSaving = false,
  isWholesale = false,
  collectedAmount = "",
  onCollectedChange,
}) {
  const collected = collectedAmount === "" ? 0 : Number(collectedAmount) || 0;
  const remaining = Number(finalTotal || 0) - collected;
  return (
    <div className={styles.totalContainer}>
      <hr />
      <div className={styles.totalBox}>
        <h3>الإجمالي</h3>
        <strong>{finalTotal} EGP</strong>
        {appliedDiscount > 0 && (
          <div>
            <strong>الخصم: {appliedDiscount} EGP</strong>
          </div>
        )}
      </div>
      {isWholesale && (
        <div style={{ display: "flex", flexDirection: "column", gap: "6px", margin: "8px 0" }}>
          <label style={{ fontWeight: 600 }}>تحصيل (المبلغ اللي اتدفع من العميل)</label>
          <input
            type="number"
            min="0"
            value={collectedAmount}
            onChange={(e) => onCollectedChange?.(e.target.value)}
            placeholder="0"
            disabled={isSaving}
            style={{
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid var(--border-color)",
              background: "var(--surface)",
              color: "var(--text-primary)",
              fontFamily: "inherit",
              fontSize: "15px",
            }}
          />
          <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600 }}>
            <span>الباقي على العميل:</span>
            <span style={{ color: remaining > 0 ? "#dc2626" : "var(--success)" }}>
              {remaining} EGP
            </span>
          </div>
        </div>
      )}
      <div className={styles.resetBtns}>
        <button 
          onClick={onSuspendInvoice} 
          className={styles.suspendBtn}
          disabled={isSaving}
        >
          <FaBookmark />
          تعليق الفاتورة
        </button>
        <button 
          onClick={onOpenClientModal} 
          className={styles.saveBtn}
          disabled={isSaving}
        >
          {isSaving ? "جاري الحفظ..." : "اضف العميل"}
        </button>
      </div>
    </div>
  );
}
