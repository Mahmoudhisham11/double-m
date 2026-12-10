"use client";
import styles from "../styles.module.css";
import { useState, useEffect } from "react";
import { CONFIG, PERMISSIONS } from "@/constants/config";
import { useNotification } from "@/contexts/NotificationContext";
import { getAvailableQuantity } from "@/utils/productHelpers";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/app/firebase";
import PasswordModal from "./PasswordModal";
import { FiEye, FiEyeOff } from "react-icons/fi";

export default function PriceModal({
  isOpen,
  onClose,
  product,
  onAddToCart,
}) {
  const { error: showError } = useNotification();
  const [price, setPrice] = useState(0);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pendingPrice, setPendingPrice] = useState(null);
  const [showFinalPrice, setShowFinalPrice] = useState(true);
  // صنف الجملة: البيع بعدد السيريهات
  const [qty, setQty] = useState(1);
  const isSeries = !!product?.isWholesale;

  useEffect(() => {
    if (product) {
      setPrice(product.sellPrice ?? product.finalPrice ?? 0);
      setQty(1);
    }
  }, [product]);

  if (!isOpen || !product) return null;

  const handlePasswordConfirm = (password) => {
    setShowPasswordModal(false);
    const priceNum = Number(pendingPrice);
    const finalPrice = Number(product.finalPrice);

    if (password === CONFIG.DISCOUNT_PASSWORDS.LIMITED_ACCESS) {
      const minAllowed = finalPrice - CONFIG.DISCOUNT_PASSWORDS.LIMITED_DISCOUNT_AMOUNT;
      if (priceNum < minAllowed) {
        showError(`مسموح تنزل حتى ${minAllowed} فقط`);
        setPendingPrice(null);
        return;
      }
    } else if (password !== CONFIG.DISCOUNT_PASSWORDS.FULL_ACCESS) {
      showError("الباسورد غير صحيح");
      setPendingPrice(null);
      return;
    }

    // Password is correct, proceed with adding to cart
    proceedWithAdd(priceNum);
  };

  const proceedWithAdd = async (priceNum) => {
    const sellPrice = Number(product.sellPrice);

    if (priceNum > sellPrice) {
      showError(`السعر أكبر من السعر الافتراضي: ${sellPrice}`);
      setPendingPrice(null);
      return;
    }

    // Check available quantity for simple products
    if (product.id) {
      try {
        const isOffer = product.isOffer || false;
        const collectionName = isOffer ? "offers" : "lacosteProducts";
        const prodRef = doc(db, collectionName, product.id);
        const prodSnap = await getDoc(prodRef);
        
        if (prodSnap.exists()) {
          const prodData = prodSnap.data();
          const available = getAvailableQuantity(prodData, null, null);
          const requestedQty = isSeries ? Number(qty) || 0 : 1;

          if (requestedQty > available) {
            showError(
              `⚠️ الكمية المطلوبة (${requestedQty}) أكبر من المتاح\nالكمية المتاحة: ${available}`
            );
            setPendingPrice(null);
            return;
          }
        }
      } catch (err) {
        console.error("Error checking availability:", err);
      }
    }

    await onAddToCart(product, {
      price: priceNum,
      quantity: isSeries ? Number(qty) || 1 : 1,
    });

    setPendingPrice(null);
    onClose();
  };

  const handleAdd = async () => {
    if (!price) {
      showError("من فضلك أدخل السعر");
      return;
    }
    if (isSeries && (!Number.isInteger(Number(qty)) || Number(qty) < 1)) {
      showError("من فضلك أدخل عدد السيريهات (رقم صحيح أكبر من صفر)");
      return;
    }

    const priceNum = Number(price);
    const finalPrice = Number(product.finalPrice);
    const sellPrice = Number(product.sellPrice);

    // Validate price
    if (priceNum < finalPrice) {
      // Check if user is admin
      const userName = typeof window !== "undefined" ? localStorage.getItem("userName") : "";
      const isAdmin = userName ? PERMISSIONS.EDIT_PRICES(userName) : false;

      if (isAdmin) {
        // Admin can add product directly without password
        await proceedWithAdd(priceNum);
        return;
      }

      // Non-admin users need password
      setPendingPrice(price);
      setShowPasswordModal(true);
      return;
    }

    if (priceNum > sellPrice) {
      showError(`السعر أكبر من السعر الافتراضي: ${sellPrice}`);
      return;
    }

    await proceedWithAdd(priceNum);
  };

  return (
    <div className={styles.popupOverlay} onClick={onClose}>
      <div className={styles.popupBox} onClick={(e) => e.stopPropagation()}>
        <h3>تحديد السعر — {product.name}</h3>
        {product.code && (
          <div style={{ marginBottom: "10px", fontSize: "14px", color: "#666" }}>
            <strong>كود المنتج:</strong> {product.code}
          </div>
        )}
        {isSeries && (
          <>
            <div style={{ marginBottom: "8px", fontSize: "14px" }}>
              السيري = {product.piecesPerSeries} قطعة — المتاح: {product.quantity || 0} سيري
            </div>
            <label>عدد السيريهات:</label>
            <input
              type="number"
              min="1"
              step="1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className={styles.modalInput}
            />
          </>
        )}
        <label>{isSeries ? "سعر السيري:" : "السعر:"}</label>
        <input
          type="number"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder={`أدخل سعر ≥ ${product.finalPrice}`}
          className={styles.modalInput}
        />
        <div className={styles.priceInfo}>
          <p style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span>السعر النهائي:</span>
            <span>{showFinalPrice ? `${product.finalPrice} EGP` : "*****"}</span>
            <button
              type="button"
              onClick={() => setShowFinalPrice(!showFinalPrice)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "4px",
                display: "flex",
                alignItems: "center",
                color: "#666",
              }}
              title={showFinalPrice ? "إخفاء السعر" : "إظهار السعر"}
            >
              {showFinalPrice ? <FiEyeOff size={18} /> : <FiEye size={18} />}
            </button>
          </p>
          <p>السعر الافتراضي: {product.sellPrice} EGP</p>
        </div>
        <div className={styles.popupBtns}>
          <button onClick={onClose} className={styles.cancelBtn}>
            إلغاء
          </button>
          <button onClick={handleAdd} className={styles.addBtn}>
            أضف للسلة
          </button>
        </div>
      </div>

      <PasswordModal
        isOpen={showPasswordModal}
        onClose={() => {
          setShowPasswordModal(false);
          setPendingPrice(null);
        }}
        onConfirm={handlePasswordConfirm}
        finalPrice={product?.finalPrice}
        title="إدخال كلمة المرور"
        message="أدخل كلمة المرور للسماح بالخصم"
      />
    </div>
  );
}


