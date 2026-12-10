"use client";
import { useEffect, useState } from "react";
import { addDoc, collection, doc, updateDoc, Timestamp } from "firebase/firestore";
import { db } from "@/app/firebase";

const emptyForm = {
  name: "",
  section: "",
  merchantName: "",
  piecesPerSeries: "",
  seriesCount: "",
  pieceBuyPrice: "",
  pieceSellPrice: "",
  pieceFinalPrice: "",
};

const overlay = {
  position: "fixed",
  inset: 0,
  background: "rgba(0,0,0,0.5)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  zIndex: 2000,
  padding: "16px",
};
const box = {
  background: "var(--surface)",
  color: "var(--text-primary)",
  borderRadius: "16px",
  padding: "24px",
  width: "520px",
  maxWidth: "100%",
  maxHeight: "90vh",
  overflowY: "auto",
  direction: "rtl",
  fontFamily: "Cairo, sans-serif",
};
const field = {
  width: "100%",
  padding: "10px 12px",
  borderRadius: "10px",
  border: "1px solid var(--border-color)",
  background: "var(--surface-hover)",
  color: "var(--text-primary)",
  fontFamily: "inherit",
  fontSize: "14px",
  marginTop: "4px",
};
const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" };
const label = { fontWeight: 600, fontSize: "14px" };

/**
 * إضافة / تعديل صنف في فرع الجملة
 * الصنف ليه كمية بس (من غير ألوان ومقاسات)، بيتحدد عدد قطع السيري،
 * والكمية بتتسجل بعدد السيريهات. الأسعار بتتكتب للقطعة، وسعر السيري بيتحسب.
 * في الفاتورة البيع بالسيري: sellPrice / buyPrice / finalPrice متخزنين لسعر السيري.
 */
export default function WholesaleProductModal({
  isOpen,
  onClose,
  product,
  shop,
  sections = [],
  getNextCode,
  onSuccess,
  onError,
}) {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (product) {
      const pps = Number(product.piecesPerSeries || 1);
      setForm({
        name: product.name || "",
        section: product.section || "",
        merchantName: product.merchantName || "",
        piecesPerSeries: String(pps),
        seriesCount: String(product.quantity ?? ""),
        pieceBuyPrice: String(product.pieceBuyPrice ?? (Number(product.buyPrice || 0) / pps)),
        pieceSellPrice: String(product.pieceSellPrice ?? (Number(product.sellPrice || 0) / pps)),
        pieceFinalPrice: String(product.pieceFinalPrice ?? (Number(product.finalPrice || 0) / pps)),
      });
    } else {
      setForm(emptyForm);
    }
  }, [isOpen, product]);

  if (!isOpen) return null;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const pps = Number(form.piecesPerSeries) || 0;
  const count = Number(form.seriesCount) || 0;
  const seriesBuy = Number(form.pieceBuyPrice || 0) * pps;
  const seriesSell = Number(form.pieceSellPrice || 0) * pps;
  const seriesFinal = Number(form.pieceFinalPrice || 0) * pps;

  const handleSave = async () => {
    if (!form.name.trim()) return onError?.("يرجى إدخال اسم الصنف");
    if (!Number.isInteger(pps) || pps <= 0) return onError?.("يرجى إدخال عدد قطع السيري (رقم صحيح أكبر من صفر)");
    if (!Number.isInteger(count) || count < 0 || (!product && count === 0))
      return onError?.("يرجى إدخال الكمية بعدد السيريهات (رقم صحيح)");
    if (!(Number(form.pieceBuyPrice) > 0)) return onError?.("يرجى إدخال سعر شراء القطعة");
    if (!(Number(form.pieceSellPrice) > 0)) return onError?.("يرجى إدخال سعر بيع القطعة");
    if (!(Number(form.pieceFinalPrice) > 0)) return onError?.("يرجى إدخال السعر النهائي للقطعة");
    if (Number(form.pieceFinalPrice) > Number(form.pieceSellPrice))
      return onError?.("السعر النهائي لازم يكون أقل من أو يساوي سعر البيع");

    const data = {
      name: form.name.trim(),
      section: form.section || "",
      merchantName: form.merchantName.trim(),
      isWholesale: true,
      unit: "series",
      piecesPerSeries: pps,
      quantity: count, // الكمية بعدد السيريهات
      pieceBuyPrice: Number(form.pieceBuyPrice),
      pieceSellPrice: Number(form.pieceSellPrice),
      pieceFinalPrice: Number(form.pieceFinalPrice),
      buyPrice: seriesBuy, // سعر شراء السيري
      sellPrice: seriesSell, // سعر بيع السيري
      finalPrice: seriesFinal, // أقل سعر للسيري
      colors: null,
      category: "",
      sizeType: "",
    };

    setSaving(true);
    try {
      if (product?.id) {
        await updateDoc(doc(db, "lacosteProducts", product.id), data);
        onSuccess?.("✅ تم تعديل الصنف بنجاح");
      } else {
        const code = await getNextCode();
        const newProduct = { ...data, code, date: Timestamp.now(), shop, type: "product" };
        await addDoc(collection(db, "lacosteProducts"), newProduct);
        await addDoc(collection(db, "wared"), newProduct);
        onSuccess?.(`✅ تم إضافة الصنف بنجاح (كود ${code})`);
      }
      onClose();
    } catch (err) {
      console.error("Error saving wholesale product:", err);
      onError?.(`حدث خطأ أثناء حفظ الصنف: ${err.message || "خطأ غير معروف"}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={overlay} onClick={() => !saving && onClose()}>
      <div style={box} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ textAlign: "center", marginBottom: "16px" }}>
          {product ? `تعديل الصنف — ${product.name}` : "إضافة صنف جملة"}
        </h3>

        <div style={grid}>
          <div style={{ gridColumn: "1 / -1" }}>
            <label style={label}>اسم الصنف</label>
            <input style={field} value={form.name} onChange={set("name")} disabled={saving} />
          </div>
          <div>
            <label style={label}>القسم</label>
            <select style={field} value={form.section} onChange={set("section")} disabled={saving}>
              <option value="">اختر القسم</option>
              {sections.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={label}>اسم التاجر</label>
            <input style={field} value={form.merchantName} onChange={set("merchantName")} disabled={saving} />
          </div>
          <div>
            <label style={label}>عدد قطع السيري</label>
            <input style={field} type="number" min="1" step="1" value={form.piecesPerSeries} onChange={set("piecesPerSeries")} placeholder="مثال: 4" disabled={saving} />
          </div>
          <div>
            <label style={label}>الكمية (عدد السيريهات)</label>
            <input style={field} type="number" min="0" step="1" value={form.seriesCount} onChange={set("seriesCount")} placeholder="مثال: 25" disabled={saving} />
          </div>
          <div>
            <label style={label}>سعر شراء القطعة</label>
            <input style={field} type="number" min="0" value={form.pieceBuyPrice} onChange={set("pieceBuyPrice")} disabled={saving} />
          </div>
          <div>
            <label style={label}>سعر بيع القطعة</label>
            <input style={field} type="number" min="0" value={form.pieceSellPrice} onChange={set("pieceSellPrice")} disabled={saving} />
          </div>
          <div>
            <label style={label}>السعر النهائي للقطعة (أقل سعر)</label>
            <input style={field} type="number" min="0" value={form.pieceFinalPrice} onChange={set("pieceFinalPrice")} disabled={saving} />
          </div>
        </div>

        <div
          style={{
            marginTop: "16px",
            padding: "12px",
            borderRadius: "10px",
            background: "var(--surface-hover)",
            lineHeight: 1.9,
            fontSize: "14px",
          }}
        >
          <div>إجمالي القطع: <strong>{pps * count}</strong> قطعة ({count} سيري × {pps} قطعة)</div>
          <div>سعر شراء السيري: <strong>{seriesBuy.toFixed(2)}</strong> جنيه</div>
          <div>سعر بيع السيري: <strong>{seriesSell.toFixed(2)}</strong> جنيه</div>
          <div>أقل سعر للسيري: <strong>{seriesFinal.toFixed(2)}</strong> جنيه</div>
        </div>

        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", marginTop: "20px" }}>
          <button
            onClick={onClose}
            disabled={saving}
            style={{ padding: "8px 16px", borderRadius: "8px", border: "1px solid var(--border-color)", background: "transparent", color: "var(--text-primary)", cursor: "pointer", fontFamily: "inherit" }}
          >
            إلغاء
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            style={{ padding: "8px 16px", borderRadius: "8px", border: "none", background: "var(--main-color)", color: "#fff", cursor: "pointer", fontFamily: "inherit" }}
          >
            {saving ? "جاري الحفظ..." : product ? "حفظ التعديل" : "إضافة الصنف"}
          </button>
        </div>
      </div>
    </div>
  );
}
