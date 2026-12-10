"use client";
import styles from "./styles.module.css";
import { useMemo } from "react";
import { CONFIG, PERMISSIONS } from "@/constants/config";
import { invoicePaidAmount } from "@/hooks/useWholesaleCustomers";

export default function StatsCards({ 
  invoices, 
  totalMasrofat, 
  totalMasrofatWithReturn,
  isHidden, 
  userName,
  onTopEmployeeClick,
  isWholesale = false,
  openPayments = [],
}) {
  const stats = useMemo(() => {
    const totalSales = invoices.reduce((sum, i) => sum + (i.total || 0), 0);
    
    const finalProfit = invoices.reduce((sum, i) => {
      if (typeof i.profit === "number") return sum + i.profit;
      const calculatedProfit = (i.cart || []).reduce(
        (p, item) =>
          p +
          ((item.sellPrice || 0) - (item.buyPrice || 0)) * (item.quantity || 0),
        0
      );
      return sum + calculatedProfit;
    }, 0);

    // الجملة: الكاش الفعلي = المحصّل وقت البيع + تحصيلات العملاء في اليوم المفتوح
    const collectedFromInvoices = invoices.reduce((sum, i) => sum + invoicePaidAmount(i), 0);
    const collectedPayments = openPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const totalCollected = collectedFromInvoices + collectedPayments;
    const creditSales = Number(totalSales) - collectedFromInvoices;

    // صافي المبيع = المبيعات (أو المحصّل في الجملة) - جميع المصروفات (بما فيها فاتورة مرتجع)
    const finallyTotal =
      (isWholesale ? totalCollected : Number(totalSales)) -
      Number(totalMasrofatWithReturn || totalMasrofat);
    
    // حساب أنشط موظف بناءً على عدد القطع المباعة من dailySales (وليس إجمالي المبلغ)
    const employeePieces = {};
    invoices.forEach((invoice) => {
      if (!invoice.employee || invoice.employee === "غير محدد") return;
      const piecesInInvoice = (invoice.cart || []).reduce(
        (sum, item) => sum + (item.quantity || 0),
        0
      );
      if (!piecesInInvoice) return;
      employeePieces[invoice.employee] =
        (employeePieces[invoice.employee] || 0) + piecesInInvoice;
    });
    
    const topEmployee =
      Object.entries(employeePieces).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      "لا يوجد موظفين";

    return {
      totalSales,
      finalProfit,
      finallyTotal,
      topEmployee,
      totalCollected,
      collectedPayments,
      creditSales,
      netProfit: Number(finalProfit) - Number(totalMasrofat) // صافي الربح بدون فاتورة مرتجع
    };
  }, [invoices, totalMasrofat, totalMasrofatWithReturn, isWholesale, openPayments]);

  const canViewProfit = PERMISSIONS.VIEW_PROFIT(userName);
  // أنشط موظف وإحصائيات الموظفين للمستخدمين المسجلين في CONFIG فقط
  const canViewTopEmployee = PERMISSIONS.VIEW_TOP_EMPLOYEE(userName);

  return (
    <div className={styles.summaryCards}>
      <div className={styles.summaryCard}>
        <span className={styles.summaryLabel}>عدد الفواتير</span>
        <span className={styles.summaryValue}>{isHidden ? "****" : invoices.length}</span>
      </div>
      
      <div className={styles.summaryCard}>
        <span className={styles.summaryLabel}>المبيعات</span>
        <span className={styles.summaryValue}>
          {isHidden ? "****" : `${stats.totalSales} جنيه`}
        </span>
      </div>
      
      {isWholesale && (
        <>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>المحصّل</span>
            <span className={styles.summaryValue}>
              {isHidden ? "****" : `${stats.totalCollected} جنيه`}
            </span>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>آجل (على العملاء)</span>
            <span className={styles.summaryValue}>
              {isHidden ? "****" : `${stats.creditSales} جنيه`}
            </span>
          </div>
        </>
      )}

      <div className={styles.summaryCard}>
        <span className={styles.summaryLabel}>المصاريف</span>
        <span className={styles.summaryValue}>{isHidden ? "****" : `${totalMasrofatWithReturn || totalMasrofat} جنيه`}</span>
      </div>
      
      <div className={styles.summaryCard}>
        <span className={styles.summaryLabel}>صافي المبيع</span>
        <span className={styles.summaryValue}>
          {isHidden ? "****" : `${stats.finallyTotal} جنيه`}
        </span>
      </div>
      
      {canViewProfit && (
        <>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>الربح</span>
            <span className={styles.summaryValue}>
              {isHidden ? "****" : `${stats.finalProfit} جنيه`}
            </span>
          </div>
          <div className={styles.summaryCard}>
            <span className={styles.summaryLabel}>صافي الربح</span>
            <span className={styles.summaryValue}>
              {isHidden ? "****" : `${stats.netProfit} جنيه`}
            </span>
          </div>
        </>
      )}
      
      {canViewTopEmployee && (
      <div 
        className={styles.summaryCard}
        style={{ cursor: "pointer" }}
        title="اضغط لعرض إحصائيات كل الموظفين"
        onClick={() => {
          if (onTopEmployeeClick) {
            onTopEmployeeClick(
              stats.topEmployee !== "لا يوجد موظفين" ? stats.topEmployee : ""
            );
          }
        }}
      >
        <span className={styles.summaryLabel}>أنشط موظف</span>
        <span className={styles.summaryValue}>{isHidden ? "****" : stats.topEmployee}</span>
      </div>
      )}
    </div>
  );
}



