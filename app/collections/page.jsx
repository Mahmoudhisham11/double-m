"use client";
import SideBar from "@/components/SideBar/page";
import styles from "./styles.module.css";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  Timestamp,
} from "firebase/firestore";
import { db } from "@/app/firebase";
import { NotificationProvider, useNotification } from "@/contexts/NotificationContext";
import { useCurrentBranchType } from "@/hooks/useBranches";
import {
  useWholesaleCustomers,
  invoicePaidAmount,
  invoiceRemaining,
} from "@/hooks/useWholesaleCustomers";

const toDate = (value) => {
  if (!value) return null;
  if (value.toDate) return value.toDate();
  if (value.seconds) return new Date(value.seconds * 1000);
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
};

const formatDate = (value) => {
  const d = toDate(value);
  return d ? d.toLocaleDateString("ar-EG") : "-";
};

const money = (n) => `${Number(n || 0).toLocaleString("en-US")} ج`;

function CollectionsContent() {
  const router = useRouter();
  const { success, error: showError } = useNotification();
  const branchType = useCurrentBranchType();
  const [shop, setShop] = useState("");
  const [userName, setUserName] = useState("");
  const [search, setSearch] = useState("");
  const [dailyInvoices, setDailyInvoices] = useState([]);
  const [reportInvoices, setReportInvoices] = useState([]);
  const [payments, setPayments] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [payModal, setPayModal] = useState(null); // customer
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [addModal, setAddModal] = useState(false);
  const [editData, setEditData] = useState(null); // {id, name, phone}

  useEffect(() => {
    if (typeof window === "undefined") return;
    const u = localStorage.getItem("userName");
    if (!u) {
      router.push("/");
      return;
    }
    setUserName(u);
    setShop(localStorage.getItem("shop") || "");
  }, [router]);

  // الصفحة دي لفروع الجملة بس
  useEffect(() => {
    if (branchType && branchType !== "wholesale") router.replace("/");
  }, [branchType, router]);

  const enabled = !!shop && branchType === "wholesale";
  const customers = useWholesaleCustomers(shop, enabled);

  useEffect(() => {
    if (!enabled) return;
    const mapDocs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const unsubs = [
      onSnapshot(
        query(collection(db, "dailySales"), where("shop", "==", shop), where("isWholesale", "==", true)),
        (snap) => setDailyInvoices(mapDocs(snap)),
        (err) => console.error(err)
      ),
      onSnapshot(
        query(collection(db, "reports"), where("shop", "==", shop), where("isWholesale", "==", true)),
        (snap) => setReportInvoices(mapDocs(snap)),
        (err) => console.error(err)
      ),
      onSnapshot(
        query(collection(db, "customerPayments"), where("shop", "==", shop)),
        (snap) => setPayments(mapDocs(snap)),
        (err) => console.error(err)
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [enabled, shop]);

  // تجميع بيانات كل عميل
  const summaries = useMemo(() => {
    const allInvoices = [...dailyInvoices, ...reportInvoices];
    return customers
      .map((c) => {
        const invoices = allInvoices
          .filter((inv) => inv.customerId === c.id)
          .sort((a, b) => (toDate(b.date)?.getTime() || 0) - (toDate(a.date)?.getTime() || 0));
        const custPayments = payments
          .filter((p) => p.customerId === c.id)
          .sort((a, b) => (toDate(b.date)?.getTime() || 0) - (toDate(a.date)?.getTime() || 0));
        const totalInvoices = invoices.reduce((s, i) => s + Number(i.total || 0), 0);
        const paidAtSale = invoices.reduce((s, i) => s + invoicePaidAmount(i), 0);
        const totalPayments = custPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
        const balance = totalInvoices - paidAtSale - totalPayments;
        return { ...c, invoices, payments: custPayments, totalInvoices, paidAtSale, totalPayments, balance };
      })
      .sort((a, b) => b.balance - a.balance);
  }, [customers, dailyInvoices, reportInvoices, payments]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return summaries;
    return summaries.filter(
      (c) => (c.name || "").toLowerCase().includes(s) || (c.phone || "").includes(s)
    );
  }, [summaries, search]);

  const totals = useMemo(
    () => ({
      customers: summaries.length,
      debt: summaries.reduce((s, c) => s + Math.max(c.balance, 0), 0),
      debtors: summaries.filter((c) => c.balance > 0).length,
    }),
    [summaries]
  );

  const selected = summaries.find((c) => c.id === selectedId) || null;

  const openPay = (customer) => {
    setPayModal(customer);
    setPayAmount(customer.balance > 0 ? String(customer.balance) : "");
    setPayNote("");
  };

  const handlePay = async () => {
    const customer = summaries.find((c) => c.id === payModal?.id);
    if (!customer) return;
    const amount = Number(payAmount);
    if (!amount || amount <= 0) {
      showError("❌ اكتب مبلغ صحيح");
      return;
    }
    if (amount > customer.balance) {
      showError("❌ المبلغ أكبر من المتبقي على العميل");
      return;
    }
    setSaving(true);
    try {
      await addDoc(collection(db, "customerPayments"), {
        shop,
        customerId: customer.id,
        customerName: customer.name,
        amount,
        note: payNote.trim(),
        date: Timestamp.now(),
        dayClosed: false,
        userName,
      });
      success("✅ تم تسجيل التحصيل");
      setPayModal(null);
    } catch (err) {
      console.error(err);
      showError("❌ حصل خطأ أثناء تسجيل التحصيل");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCustomer = async () => {
    const name = (editData?.name || "").trim();
    if (!name) {
      showError("❌ اكتب اسم العميل");
      return;
    }
    const duplicate = customers.find(
      (c) => c.id !== editData.id && (c.name || "").trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      showError("❌ في عميل بنفس الاسم");
      return;
    }
    setSaving(true);
    try {
      const phone = (editData.phone || "").trim();
      if (editData.id) {
        await updateDoc(doc(db, "wholesaleCustomers", editData.id), { name, phone });
        success("✅ تم تعديل بيانات العميل");
      } else {
        await addDoc(collection(db, "wholesaleCustomers"), {
          shop,
          name,
          phone,
          createdAt: Timestamp.now(),
        });
        success("✅ تم إضافة العميل");
      }
      setEditData(null);
      setAddModal(false);
    } catch (err) {
      console.error(err);
      showError("❌ حصل خطأ أثناء الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const balanceClass = (b) => (b > 0 ? styles.debt : styles.settled);

  return (
    <div className={styles.page}>
      <SideBar />
      <div className={styles.content}>
        <div className={styles.header}>
          <h1 className={styles.title}>التحصيل</h1>
          <div className={styles.controls}>
            <input
              className={styles.search}
              placeholder="ابحث باسم العميل أو الموبايل"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              className={styles.btn}
              onClick={() => {
                setEditData({ id: null, name: "", phone: "" });
                setAddModal(true);
              }}
            >
              + إضافة عميل
            </button>
          </div>
        </div>

        <div className={styles.cards}>
          <div className={styles.card}>
            <span className={styles.cardLabel}>عدد العملاء</span>
            <span className={styles.cardValue}>{totals.customers}</span>
          </div>
          <div className={styles.card}>
            <span className={styles.cardLabel}>عملاء عليهم فلوس</span>
            <span className={styles.cardValue}>{totals.debtors}</span>
          </div>
          <div className={styles.card}>
            <span className={styles.cardLabel}>إجمالي المستحق على العملاء</span>
            <span className={`${styles.cardValue} ${styles.debt}`}>{money(totals.debt)}</span>
          </div>
        </div>

        <div className={styles.tableWrapper}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>العميل</th>
                <th>الموبايل</th>
                <th>عدد الفواتير</th>
                <th>إجمالي الفواتير</th>
                <th>المدفوع</th>
                <th>المتبقي</th>
                <th>إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className={styles.empty}>
                    لا يوجد عملاء
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} style={{ cursor: "pointer" }} onClick={() => setSelectedId(c.id)}>
                    <td>{c.name}</td>
                    <td>{c.phone || "-"}</td>
                    <td>{c.invoices.length}</td>
                    <td>{money(c.totalInvoices)}</td>
                    <td>{money(c.paidAtSale + c.totalPayments)}</td>
                    <td className={balanceClass(c.balance)}>{money(c.balance)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        className={`${styles.btn} ${styles.btnSmall}`}
                        disabled={c.balance <= 0}
                        onClick={() => openPay(c)}
                      >
                        تحصيل
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* تفاصيل العميل */}
      {selected && (
        <div className={styles.overlay} onClick={() => setSelectedId(null)}>
          <div className={styles.modalWide} onClick={(e) => e.stopPropagation()}>
            <h3>{selected.name}</h3>
            <div className={styles.infoGrid}>
              <div className={styles.infoBox}>
                <span className={styles.cardLabel}>الموبايل</span>
                <strong>{selected.phone || "-"}</strong>
              </div>
              <div className={styles.infoBox}>
                <span className={styles.cardLabel}>إجمالي الفواتير</span>
                <strong>{money(selected.totalInvoices)}</strong>
              </div>
              <div className={styles.infoBox}>
                <span className={styles.cardLabel}>المدفوع وقت البيع</span>
                <strong>{money(selected.paidAtSale)}</strong>
              </div>
              <div className={styles.infoBox}>
                <span className={styles.cardLabel}>تحصيلات لاحقة</span>
                <strong>{money(selected.totalPayments)}</strong>
              </div>
              <div className={styles.infoBox}>
                <span className={styles.cardLabel}>المتبقي</span>
                <strong className={balanceClass(selected.balance)}>{money(selected.balance)}</strong>
              </div>
            </div>

            <div className={styles.actions}>
              <button
                className={styles.btnOutline}
                onClick={() =>
                  setEditData({ id: selected.id, name: selected.name || "", phone: selected.phone || "" })
                }
              >
                تعديل البيانات
              </button>
              <button className={styles.btn} disabled={selected.balance <= 0} onClick={() => openPay(selected)}>
                تحصيل
              </button>
            </div>

            <h4>الفواتير ({selected.invoices.length})</h4>
            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>رقم الفاتورة</th>
                    <th>التاريخ</th>
                    <th>الأصناف</th>
                    <th>الإجمالي</th>
                    <th>المدفوع وقت البيع</th>
                    <th>الباقي من الفاتورة</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.invoices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className={styles.empty}>
                        لا توجد فواتير
                      </td>
                    </tr>
                  ) : (
                    selected.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td>{inv.invoiceNumber ?? "-"}</td>
                        <td>{formatDate(inv.date)}</td>
                        <td style={{ whiteSpace: "normal" }}>
                          {(inv.cart || [])
                            .map((item) => `${item.name} × ${item.quantity}`)
                            .join("، ")}
                        </td>
                        <td>{money(inv.total)}</td>
                        <td>{money(invoicePaidAmount(inv))}</td>
                        <td className={balanceClass(invoiceRemaining(inv))}>{money(invoiceRemaining(inv))}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <h4>التحصيلات ({selected.payments.length})</h4>
            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>التاريخ</th>
                    <th>المبلغ</th>
                    <th>ملاحظة</th>
                    <th>المستخدم</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.payments.length === 0 ? (
                    <tr>
                      <td colSpan={4} className={styles.empty}>
                        لا توجد تحصيلات
                      </td>
                    </tr>
                  ) : (
                    selected.payments.map((p) => (
                      <tr key={p.id}>
                        <td>{formatDate(p.date)}</td>
                        <td className={styles.settled}>{money(p.amount)}</td>
                        <td style={{ whiteSpace: "normal" }}>{p.note || "-"}</td>
                        <td>{p.userName || "-"}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className={styles.actions}>
              <button className={styles.btnOutline} onClick={() => setSelectedId(null)}>
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* تسجيل تحصيل */}
      {payModal && (
        <div className={styles.overlay} onClick={() => !saving && setPayModal(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3>تحصيل من {payModal.name}</h3>
            <p style={{ textAlign: "center" }}>
              المتبقي على العميل:{" "}
              <strong className={styles.debt}>
                {money(summaries.find((c) => c.id === payModal.id)?.balance)}
              </strong>
            </p>
            <div className={styles.field}>
              <label>المبلغ المحصّل</label>
              <input
                type="number"
                min="0"
                className={styles.input}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </div>
            <div className={styles.field}>
              <label>ملاحظة (اختياري)</label>
              <input className={styles.input} value={payNote} onChange={(e) => setPayNote(e.target.value)} />
            </div>
            <div className={styles.actions}>
              <button className={styles.btnOutline} disabled={saving} onClick={() => setPayModal(null)}>
                إلغاء
              </button>
              <button className={styles.btn} disabled={saving} onClick={handlePay}>
                {saving ? "جاري الحفظ..." : "تسجيل التحصيل"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* إضافة / تعديل عميل */}
      {(addModal || (editData && editData.id)) && editData && (
        <div
          className={styles.overlay}
          onClick={() => {
            if (saving) return;
            setEditData(null);
            setAddModal(false);
          }}
        >
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3>{editData.id ? "تعديل بيانات العميل" : "إضافة عميل"}</h3>
            <div className={styles.field}>
              <label>اسم العميل</label>
              <input
                className={styles.input}
                value={editData.name}
                onChange={(e) => setEditData({ ...editData, name: e.target.value })}
              />
            </div>
            <div className={styles.field}>
              <label>الموبايل</label>
              <input
                className={styles.input}
                value={editData.phone}
                onChange={(e) => setEditData({ ...editData, phone: e.target.value })}
              />
            </div>
            <div className={styles.actions}>
              <button
                className={styles.btnOutline}
                disabled={saving}
                onClick={() => {
                  setEditData(null);
                  setAddModal(false);
                }}
              >
                إلغاء
              </button>
              <button className={styles.btn} disabled={saving} onClick={handleSaveCustomer}>
                {saving ? "جاري الحفظ..." : "حفظ"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CollectionsPage() {
  return (
    <NotificationProvider>
      <CollectionsContent />
    </NotificationProvider>
  );
}
