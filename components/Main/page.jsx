"use client";
import { useState, useEffect, useCallback, useMemo } from "react";
import SideBar from "../SideBar/page";
import styles from "./styles.module.css";
import { FaBars } from "react-icons/fa6";
import { FaRegEye, FaRegEyeSlash } from "react-icons/fa";
import { FaWifi } from "react-icons/fa";
import { FaSatellite } from "react-icons/fa";
import { collection, query, where, getDocs, doc, getDoc } from "firebase/firestore";
import { getAvailableQuantity } from "@/utils/productHelpers";
import { db } from "@/app/firebase";
import { NotificationProvider, useNotification } from "@/contexts/NotificationContext";
import { useCart } from "@/hooks/useCart";
import { useProducts } from "@/hooks/useProducts";
import { useOffers } from "@/hooks/useOffers";
import { useInvoices } from "@/hooks/useInvoices";
import { useEmployees } from "@/hooks/useEmployees";
import { useCurrentBranchType } from "@/hooks/useBranches";
import {
  useWholesaleCustomers,
  useOpenCustomerPayments,
  findOrCreateCustomer,
} from "@/hooks/useWholesaleCustomers";
import { useMasrofat } from "@/hooks/useMasrofat";
import { CONFIG, PERMISSIONS } from "@/constants/config";
import { calculateFinalTotal } from "@/utils/cartHelpers";
import { invoiceService } from "./services/invoiceService";
import { stockService } from "./services/stockService";
import { closeDayService } from "./services/closeDayService";
import { printInvoice } from "./utils/printInvoice";
import StatsCards from "./StatsCards";
import InvoiceList from "./InvoiceList";
import InvoiceDetails from "./InvoiceDetails";
import CartSidebar from "./CartSidebar";
import ClientModal from "./Modals/ClientModal";
import VariantModal from "./Modals/VariantModal";
import PriceModal from "./Modals/PriceModal";
import ConfirmModal from "./Modals/ConfirmModal";
import PasswordModal from "./Modals/PasswordModal";
import SuspendInvoiceModal from "./Modals/SuspendInvoiceModal";
import SuspendedInvoicesModal from "./Modals/SuspendedInvoicesModal";
import EmployeeStatsModal from "./Modals/EmployeeStatsModal";
import { useInvoiceReturn } from "./hooks/useInvoiceReturn";
import { FaBookmark, FaBook } from "react-icons/fa";
import { useOfflineSync } from "@/hooks/useOfflineSync";

function MainContent() {
  const { success, error: showError, warning } = useNotification();
  const [openSalles, setOpenSalles] = useState(false);
  const [isHidden, setIsHidden] = useState(() => {
    if (typeof window === "undefined") return true;
    return localStorage.getItem("hideFinance") === "true";
  });
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [searchClient, setSearchClient] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [showClientPopup, setShowClientPopup] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showVariantPopup, setShowVariantPopup] = useState(false);
  const [showPricePopup, setShowPricePopup] = useState(false);
  const [variantProduct, setVariantProduct] = useState(null);
  const [appliedDiscount, setAppliedDiscount] = useState(0);
  const [openSideBar, setOpenSideBar] = useState(false);
  const [showCloseDayConfirm, setShowCloseDayConfirm] = useState(false);
  const [showDeleteInvoiceConfirm, setShowDeleteInvoiceConfirm] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showSuspendModal, setShowSuspendModal] = useState(false);
  const [showSuspendedInvoicesModal, setShowSuspendedInvoicesModal] = useState(false);
  const [suspendedInvoices, setSuspendedInvoices] = useState([]);
  const [showEmployeeStatsModal, setShowEmployeeStatsModal] = useState(false);
  const [selectedEmployeeStats, setSelectedEmployeeStats] = useState(null);

  const shop = typeof window !== "undefined" ? localStorage.getItem("shop") : "";
  const userName = typeof window !== "undefined" ? localStorage.getItem("userName") : "";

  // Hooks
  const { cart, subtotal, profit, addToCart, updateQuantity, removeFromCart, clearCart } = useCart(shop);
  const { products } = useProducts(shop);
  const { offers } = useOffers(shop);
  const { invoices, filterInvoices, formatDate } = useInvoices(shop);
  const { employees } = useEmployees(shop);
  const { totalMasrofat, totalMasrofatWithReturn } = useMasrofat(shop);
  const { returnProduct, returningItemsState } = useInvoiceReturn();
  const { isOnline } = useOfflineSync();

  // فرع الجملة: تحصيل وعملاء آجل
  const isWholesale = useCurrentBranchType() === "wholesale";
  const wholesaleCustomers = useWholesaleCustomers(shop, isWholesale);
  const openPayments = useOpenCustomerPayments(shop, isWholesale);
  const [collectedAmount, setCollectedAmount] = useState("");
  
  // Product source state
  const [productSource, setProductSource] = useState("products");

  // Filtered data - using useMemo for performance
  const filteredInvoices = useMemo(
    () => filterInvoices(searchClient),
    [invoices, searchClient, filterInvoices]
  );
  const [searchCode, setSearchCode] = useState("");

  // Load suspended invoices from localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = localStorage.getItem("suspendedInvoices");
      if (saved) {
        const parsed = JSON.parse(saved);
        setSuspendedInvoices(parsed || []);
      }
    } catch (error) {
      console.error("Error loading suspended invoices:", error);
    }
  }, []);

  // Save suspended invoices to localStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem("suspendedInvoices", JSON.stringify(suspendedInvoices));
    } catch (error) {
      console.error("Error saving suspended invoices:", error);
    }
  }, [suspendedInvoices]);

  // Check user subscription
  useEffect(() => {
    if (typeof window === "undefined" || !userName) return;
    
    const checkSubscription = async () => {
      try {
        const q = query(
          collection(db, "users"),
          where("userName", "==", userName)
        );
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const userData = snapshot.docs[0].data();
          if (userData.isSubscribed === false) {
            showError("لقد تم إغلاق الحساب برجاء التواصل مع المطور");
            localStorage.clear();
            window.location.reload();
          }
        }
      } catch (err) {
        console.error("Error checking subscription:", err);
      }
    };

    checkSubscription();
  }, [userName, showError]);

  // Get current product list based on source
  const currentProducts = useMemo(() => {
    return productSource === "offers" ? offers : products;
  }, [productSource, products, offers]);

  // Product search
  useEffect(() => {
    if (!searchCode || !shop) return;

    const timer = setTimeout(() => {
      const trimmedCode = searchCode.trim();
      if (!trimmedCode) return;

      // Search in current products first
      let foundProduct = currentProducts.find(
        (p) => p.code?.toString() === trimmedCode
      );
      let foundInOffers = productSource === "offers";
      
      // If not found in current products, try the other collection
      if (!foundProduct) {
        const alternateProducts = productSource === "offers" ? products : offers;
        foundProduct = alternateProducts.find(
          (p) => p.code?.toString() === trimmedCode
        );
        
        // If found in alternate collection, update productSource and isOffer flag
        if (foundProduct) {
          foundInOffers = productSource === "products"; // If we were in products and found in offers
          setProductSource(productSource === "offers" ? "products" : "offers");
        }
      }
      
      // Ensure isOffer flag is set correctly
      if (foundProduct) {
        foundProduct = {
          ...foundProduct,
          isOffer: foundInOffers,
        };
      }
      
      if (!foundProduct) {
        // لا نمسح الحقل إذا لم نجد منتج - نترك المستخدم يرى ما كتبه
        return;
      }

      const hasVariants =
        (foundProduct.colors && foundProduct.colors.length > 0) ||
        (foundProduct.sizes && foundProduct.sizes.length > 0);

      if (hasVariants) {
        setVariantProduct(foundProduct);
        setShowVariantPopup(true);
        // مسح الحقل بعد فتح الـ modal
        setSearchCode("");
      } else {
        const alreadyInCart = cart.some(
          (item) =>
            item.originalProductId === foundProduct.id &&
            !item.color &&
            !item.size
        );
        if (!alreadyInCart) {
          setVariantProduct(foundProduct);
          setShowPricePopup(true);
          // مسح الحقل بعد فتح الـ modal
          setSearchCode("");
        } else {
          // المنتج موجود في السلة بالفعل - نمسح الحقل
          setSearchCode("");
        }
      }
    }, 800); // زيادة وقت الـ debounce إلى 800ms لإعطاء المستخدم وقت لكتابة الرقم كاملاً

    return () => clearTimeout(timer);
  }, [searchCode, currentProducts, cart, shop]);

  // Toggle hidden state
  const toggleHidden = useCallback(() => {
    // إذا كانت الأرقام مخفية، نطلب كلمة المرور لإظهارها
    if (isHidden) {
      setShowPasswordModal(true);
    } else {
      // إذا كانت الأرقام ظاهرة، يمكن إخفاؤها مباشرة
      setIsHidden(true);
      localStorage.setItem("hideFinance", "true");
    }
  }, [isHidden]);

  // التحقق من كلمة المرور لإظهار الأرقام
  const handlePasswordConfirm = useCallback((password) => {
    setShowPasswordModal(false);  
    
    const EYE_PASSWORD = "1994";
    
    if (password !== EYE_PASSWORD) {
      showError("❌ كلمة المرور غير صحيحة");
      return;
    }

    // كلمة المرور صحيحة، إظهار الأرقام
    setIsHidden(false);
    localStorage.setItem("hideFinance", "false");
    success("✅ تم إظهار الأرقام بنجاح");
  }, [success, showError]);

  // Handle add to cart with stock reservation
  const handleAddToCart = useCallback(async (product, options = {}) => {
    try {
      const qty = Number(options.quantity) || 1;
      if (qty <= 0) {
        showError("الكمية يجب أن تكون أكبر من صفر");
        return;
      }

      // Check available quantity for all products (with or without variants)
      // Note: We only check availability, we don't reserve stock until invoice is saved
      let productWithFullData = product;
      // Determine if product is from offers - check product.isOffer first, then productSource
      let isOffer = product.isOffer !== undefined ? product.isOffer : (productSource === "offers");
      let collectionName = isOffer ? "offers" : "lacosteProducts";
      let prodRef = null;
      let prodSnap = null;
      
      // Try to find product by id first, then by code if id is not available
      if (product.id) {
        // Get current product data from Firestore to check availability and get full data
        prodRef = doc(db, collectionName, product.id);
        prodSnap = await getDoc(prodRef);
        
        // If product not found in the expected collection, try the other one
        if (!prodSnap.exists()) {
          const alternateCollection = isOffer ? "lacosteProducts" : "offers";
          const alternateRef = doc(db, alternateCollection, product.id);
          const alternateSnap = await getDoc(alternateRef);
          
          if (alternateSnap.exists()) {
            // Product found in alternate collection
            prodRef = alternateRef;
            prodSnap = alternateSnap;
            collectionName = alternateCollection;
            isOffer = alternateCollection === "offers";
          }
        }
      }
      
      // If product not found by id, try searching by code
      if (!prodSnap || !prodSnap.exists()) {
        if (product.code) {
          // Search by code in the expected collection
          const q = query(
            collection(db, collectionName),
            where("code", "==", product.code.toString()),
            where("shop", "==", shop)
          );
          const querySnapshot = await getDocs(q);
          
          if (!querySnapshot.empty) {
            const docSnap = querySnapshot.docs[0];
            prodRef = docSnap.ref;
            prodSnap = docSnap;
          } else {
            // Try the alternate collection
            const alternateCollection = isOffer ? "lacosteProducts" : "offers";
            const alternateQuery = query(
              collection(db, alternateCollection),
              where("code", "==", product.code.toString()),
              where("shop", "==", shop)
            );
            const alternateSnapshot = await getDocs(alternateQuery);
            
            if (!alternateSnapshot.empty) {
              const docSnap = alternateSnapshot.docs[0];
              prodRef = docSnap.ref;
              prodSnap = docSnap;
              collectionName = alternateCollection;
              isOffer = alternateCollection === "offers";
            }
          }
        }
      }

      // كـ fallback إضافي: لو لسه مش لاقيين المنتج، جرّب البحث بالكود فقط بدون شرط المتجر
      if ((!prodSnap || !prodSnap.exists()) && product.code) {
        const collectionsToTry = ["offers", "lacosteProducts"];
        for (const coll of collectionsToTry) {
          const q2 = query(
            collection(db, coll),
            where("code", "==", product.code.toString())
          );
          const snap2 = await getDocs(q2);
          if (!snap2.empty) {
            const docSnap = snap2.docs[0];
            prodRef = docSnap.ref;
            prodSnap = docSnap;
            collectionName = coll;
            isOffer = coll === "offers";
            break;
          }
        }
      }
      
      if (prodSnap && prodSnap.exists()) {
        const prodData = prodSnap.data();
        const productId = prodSnap.id; // Use the id from Firestore
        
        // استخدام البيانات الكاملة من Firebase لضمان وجود جميع الحقول
        productWithFullData = {
          ...product,
          ...prodData,
          id: productId, // استخدام الـ id من Firestore
          isOffer: isOffer, // إضافة علامة العروض
        };
        
        const available = getAvailableQuantity(
          prodData,
          options.color || null,
          options.size || null
        );

        // Calculate quantity already in cart for the same product variant
        const existingInCart = cart
          .filter(item => 
            item.originalProductId === productId &&
            (item.color || "") === (options.color || "") &&
            (item.size || "") === (options.size || "")
          )
          .reduce((sum, item) => sum + (item.quantity || 0), 0);

        // Check if requested quantity (including existing in cart) exceeds available
        const totalRequested = existingInCart + qty;
        if (totalRequested > available) {
          const canAdd = available - existingInCart;
          showError(
            `⚠️ الكمية المطلوبة (${totalRequested}) أكبر من المتاح (${available})\n` +
            `الكمية في السلة: ${existingInCart}\n` +
            `الكمية المتاحة: ${available}\n` +
            `يمكن إضافة: ${canAdd > 0 ? canAdd : 0}`
          );
          return;
        }
      } else {
        // Product doesn't exist in either collection
        showError("المنتج غير موجود في المخزون");
        return;
      }

      // Add to cart with full product data
      const result = await addToCart(productWithFullData, options);
      if (result.success) {
        success("تم إضافة المنتج للسلة");
      } else {
        showError("فشل إضافة المنتج للسلة");
      }
    } catch (err) {
      console.error("Error adding to cart:", err);
      const errorMessage = err.message || err.toString() || "خطأ غير معروف";
      showError(`❌ حدث خطأ أثناء إضافة المنتج: ${errorMessage}`);
    }
  }, [addToCart, success, showError, shop, cart, productSource]);

  // Handle quantity change
  const handleQtyChange = useCallback(async (item, delta) => {
    // Pass all cart items to check total quantity in cart for this variant
    const result = await updateQuantity(item, delta, cart);
    if (!result.success) {
      showError(result.message || "فشل تحديث الكمية");
    }
  }, [updateQuantity, cart, showError]);

  // Handle remove from cart
  // Note: We don't restore stock when removing from cart because stock wasn't reserved
  const handleRemoveFromCart = useCallback(async (itemId) => {
    try {
      const result = await removeFromCart(itemId);
      if (result.success) {
        success("تم حذف المنتج من السلة");
      } else {
        showError("فشل حذف المنتج من السلة");
      }
    } catch (err) {
      console.error("Error removing from cart:", err);
      const errorMessage = err.message || err.toString() || "خطأ غير معروف";
      showError(`❌ حدث خطأ أثناء حذف المنتج: ${errorMessage}`);
    }
  }, [removeFromCart, success, showError]);

  // Handle save invoice
  const handleSaveInvoice = useCallback(async (clientData) => {
    if (cart.length === 0) {
      showError("يرجى إضافة منتجات إلى السلة قبل الحفظ");
      return;
    }

    // فرع الجملة: لازم عميل، والتحصيل بين صفر وإجمالي الفاتورة
    let wholesaleData = null;
    if (isWholesale) {
      const invoiceTotal = calculateFinalTotal(subtotal, appliedDiscount);
      const paid = collectedAmount === "" ? 0 : Number(collectedAmount);
      if (isNaN(paid) || paid < 0) {
        showError("يرجى إدخال مبلغ تحصيل صحيح");
        return;
      }
      if (paid > invoiceTotal) {
        showError("مبلغ التحصيل أكبر من إجمالي الفاتورة");
        return;
      }
      if (!clientData.clientName?.trim()) {
        showError("يرجى كتابة اسم العميل");
        return;
      }
      wholesaleData = { paid, invoiceTotal };
    }

    setIsSaving(true);
    try {
      // Verify all items are still available in stock before saving (using Promise.all for better performance)
      const stockChecks = await Promise.all(
        cart.map(async (item) => {
          if (!item.originalProductId) {
            return { success: true, item };
          }

          try {
            // تحديد الـ collection المناسب بناءً على isOffer
            const isOffer = item.isOffer || false;
            let collectionName = isOffer ? "offers" : "lacosteProducts";
            let prodRef = doc(db, collectionName, item.originalProductId);
            let prodSnap = await getDoc(prodRef);
            
            // لو المنتج مش موجود بالـ id، جرّب البحث بالكود
            if (!prodSnap.exists() && item.code) {
              // البحث بالكود في نفس الـ collection
              const q = query(
                collection(db, collectionName),
                where("code", "==", item.code.toString()),
                where("shop", "==", shop)
              );
              const querySnapshot = await getDocs(q);
              
              if (!querySnapshot.empty) {
                const docSnap = querySnapshot.docs[0];
                prodRef = docSnap.ref;
                prodSnap = docSnap;
              } else {
                // جرّب الـ collection التاني
                const alternateCollection = isOffer ? "lacosteProducts" : "offers";
                const alternateQuery = query(
                  collection(db, alternateCollection),
                  where("code", "==", item.code.toString()),
                  where("shop", "==", shop)
                );
                const alternateSnapshot = await getDocs(alternateQuery);
                if (!alternateSnapshot.empty) {
                  const docSnap = alternateSnapshot.docs[0];
                  prodRef = docSnap.ref;
                  prodSnap = docSnap;
                  collectionName = alternateCollection;
                }
              }
            }
            
            if (!prodSnap.exists()) {
              return {
                success: false,
                item,
                error: `المنتج "${item.name}" غير موجود في المخزون`,
              };
            }

            const prodData = prodSnap.data();
            const available = getAvailableQuantity(prodData, item.color, item.size);
            
            // Check total quantity in cart for this variant
            const totalInCart = cart
              .filter(cartItem => 
                cartItem.originalProductId === item.originalProductId &&
                (cartItem.color || "") === (item.color || "") &&
                (cartItem.size || "") === (item.size || "")
              )
              .reduce((sum, cartItem) => sum + (cartItem.quantity || 0), 0);

            if (totalInCart > available) {
              return {
                success: false,
                item,
                error: `⚠️ الكمية المطلوبة للمنتج "${item.name}" (${totalInCart}) أكبر من المتاح (${available})\nالكمية المتاحة: ${available}`,
              };
            }

            return { success: true, item };
          } catch (err) {
            console.error(`Error checking stock for item ${item.name}:`, err);
            return {
              success: false,
              item,
              error: `حدث خطأ أثناء التحقق من المنتج "${item.name}"`,
            };
          }
        })
      );

      // Check if any validation failed
      const failedCheck = stockChecks.find(check => !check.success);
      if (failedCheck) {
        showError(failedCheck.error);
        setIsSaving(false);
        return;
      }

      // فرع الجملة: تسجيل العميل (لو جديد) وربط الفاتورة بيه
      let finalClientData = clientData;
      if (wholesaleData) {
        const customer = await findOrCreateCustomer(
          shop,
          wholesaleCustomers,
          clientData.clientName,
          clientData.phone
        );
        finalClientData = {
          ...clientData,
          clientName: customer.name,
          phone: clientData.phone || customer.phone,
          isWholesale: true,
          customerId: customer.id,
          paidAmount: wholesaleData.paid,
        };
      }

      // Create invoice
      const result = await invoiceService.createInvoice(
        cart,
        finalClientData,
        shop,
        selectedEmployee
      );

      if (!result.success) {
        const errorMessage = result.message || result.error?.message || "فشل حفظ الفاتورة";
        showError(`❌ خطأ في حفظ الفاتورة: ${errorMessage}`);
        setIsSaving(false);
        return;
      }

      // Update stock - deduct quantities only when invoice is saved
      try {
        await stockService.updateStockAfterSale(cart);
      } catch (stockErr) {
        console.error("Error updating stock:", stockErr);
        showError(`⚠️ تم حفظ الفاتورة لكن حدث خطأ في تحديث المخزون: ${stockErr.message || "خطأ غير معروف"}`);
        // Continue anyway as invoice is saved
      }

      // Print invoice
      try {
        printInvoice(result.invoice);
      } catch (printErr) {
        console.error("Error printing invoice:", printErr);
        warning("تم حفظ الفاتورة لكن حدث خطأ في الطباعة");
      }

      // Clear cart
      try {
        await clearCart();
      } catch (clearErr) {
        console.error("Error clearing cart:", clearErr);
        warning("تم حفظ الفاتورة لكن حدث خطأ في مسح السلة");
      }

      success(`✅ تم حفظ الفاتورة رقم ${result.invoice?.invoiceNumber || ""} بنجاح`);
      setCollectedAmount("");
      setShowClientPopup(false);
      setOpenSalles(false);
    } catch (err) {
      console.error("Error saving invoice:", err);
      const errorMessage = err.message || err.toString() || "خطأ غير معروف";
      showError(`❌ حدث خطأ أثناء حفظ الفاتورة: ${errorMessage}\nيرجى المحاولة مرة أخرى أو التواصل مع الدعم الفني`);
    } finally {
      setIsSaving(false);
    }
  }, [cart, shop, selectedEmployee, clearCart, success, showError, isWholesale, subtotal, appliedDiscount, collectedAmount, wholesaleCustomers]);

  // Handle close day
  const handleCloseDay = useCallback(async () => {
    try {
      const result = await closeDayService.closeDay(shop, userName);
      if (result.success) {
        success(result.message);
      } else {
        showError(result.message || "فشل تقفيل اليوم");
      }
    } catch (err) {
      console.error("Error closing day:", err);
      const errorMessage = err.message || err.toString() || "خطأ غير معروف";
      showError(`❌ حدث خطأ أثناء تقفيل اليوم: ${errorMessage}`);
    }
  }, [shop, userName, success, showError]);

  // Handle clear cart (delete current invoice draft)
  // Note: This clears the cart, not a saved invoice. Stock wasn't reserved when adding to cart, so no restoration needed.
  const handleDeleteInvoice = useCallback(async () => {
    try {
      if (cart.length === 0) {
        warning("السلة فارغة بالفعل");
        return;
      }
      
      await clearCart();
      setAppliedDiscount(0);
      success("تم مسح السلة بنجاح");
    } catch (err) {
      console.error("Error clearing cart:", err);
      const errorMessage = err.message || err.toString() || "خطأ غير معروف";
      showError(`❌ حدث خطأ أثناء مسح السلة: ${errorMessage}`);
    }
  }, [clearCart, success, showError, warning, cart.length]);

  // Handle print invoice
  const handlePrintInvoice = useCallback(async (invoiceNumber) => {
    try {
      const result = await invoiceService.getInvoiceByNumber(invoiceNumber);
      if (result.success) {
        printInvoice(result.invoice);
      } else {
        showError(result.message || "الفاتورة غير موجودة");
      }
    } catch (err) {
      console.error("Error printing invoice:", err);
      const errorMessage = err.message || err.toString() || "خطأ غير معروف";
      showError(`❌ حدث خطأ أثناء طباعة الفاتورة: ${errorMessage}`);
    }
  }, [showError]);

  // Handle return product
  const handleReturn = useCallback(async (item) => {
    if (!selectedInvoice) return;
    
    try {
      await returnProduct(item, selectedInvoice.id, (updatedInvoice) => {
        // تحديث selectedInvoice بالفاتورة المحدثة
        setSelectedInvoice(updatedInvoice);
      });
    } catch (err) {
      console.error("Error in handleReturn:", err);
      // الخطأ تم معالجته في useInvoiceReturn
    }
  }, [selectedInvoice, returnProduct]);

  // Handle suspend invoice
  const handleSuspendInvoice = useCallback(async (clientName) => {
    if (cart.length === 0) {
      showError("السلة فارغة");
      return;
    }

    const currentTotal = calculateFinalTotal(subtotal, appliedDiscount);
    const suspendedInvoice = {
      id: Date.now().toString(),
      clientName,
      items: JSON.parse(JSON.stringify(cart)), // Deep copy
      subtotal,
      profit,
      total: currentTotal,
      appliedDiscount,
      createdAt: new Date().toISOString(),
    };

    setSuspendedInvoices((prev) => [...prev, suspendedInvoice]);
    await clearCart();
    setAppliedDiscount(0);
    success(`✅ تم تعليق الفاتورة للعميل: ${clientName}`);
    setShowSuspendModal(false);
  }, [cart, subtotal, profit, appliedDiscount, clearCart, success, showError]);

  // Handle restore suspended invoice
  const handleRestoreInvoice = useCallback(async (index) => {
    const invoice = suspendedInvoices[index];
    if (!invoice) return;

    // Clear current cart first
    await clearCart();
    setAppliedDiscount(0);

    // Restore cart items
    for (const item of invoice.items) {
      await addToCart(
        {
          id: item.originalProductId,
          name: item.name,
          code: item.code,
          sellPrice: item.sellPrice,
          buyPrice: item.buyPrice,
          finalPrice: item.finalPrice,
          section: item.section,
          merchantName: item.merchantName,
        },
        {
          quantity: item.quantity,
          price: item.sellPrice,
          color: item.color,
          size: item.size,
        }
      );
    }

    // Restore discount if any
    if (invoice.appliedDiscount) {
      setAppliedDiscount(invoice.appliedDiscount);
    }

    // Remove from suspended invoices
    setSuspendedInvoices((prev) => prev.filter((_, i) => i !== index));
    success(`✅ تم استعادة الفاتورة للعميل: ${invoice.clientName}`);
    setShowSuspendedInvoicesModal(false);
  }, [suspendedInvoices, addToCart, clearCart, success]);

  // Handle delete suspended invoice
  const handleDeleteSuspendedInvoice = useCallback((index) => {
    const invoice = suspendedInvoices[index];
    setSuspendedInvoices((prev) => prev.filter((_, i) => i !== index));
    success(`✅ تم حذف الفاتورة المعلقة للعميل: ${invoice?.clientName || "غير معروف"}`);
  }, [suspendedInvoices, success]);

  // Handle top employee click
  // الإحصائيات تُحسب داخل المودال من كل فواتير dailySales (حتى تقفيل اليوم وليس حتى الساعة 12)
  const handleTopEmployeeClick = useCallback((employeeName) => {
    if (!PERMISSIONS.VIEW_TOP_EMPLOYEE(userName)) return;
    setSelectedEmployeeStats({ name: employeeName });
    setShowEmployeeStatsModal(true);
  }, [userName]);

  const finalTotal = calculateFinalTotal(subtotal, appliedDiscount);

  return (
    <div className={styles.mainContainer}>
      <SideBar openSideBar={openSideBar} setOpenSideBar={setOpenSideBar} />

      <div className={styles.content}>
        <div className={styles.header}>
          <div className={styles.headerLeft}>
            <button onClick={() => setOpenSideBar(true)} className={styles.menuBtn}>
              <FaBars />
            </button>
            <h2 className={styles.title}>المبيعات اليومية</h2>
          </div>

          <div className={styles.headerActions}>
            <button 
              className={styles.connectionBtn} 
              title={isOnline ? "متصل بالإنترنت" : "غير متصل - وضع Offline"}
              style={{ 
                color: isOnline ? "#4CAF50" : "#FF9800",
                cursor: "default"
              }}
            >
              {isOnline ? <FaWifi /> : <FaSatellite />}
            </button>
            <button className={styles.eyeBtn} onClick={toggleHidden} title={isHidden ? "إظهار" : "إخفاء"}>
              {isHidden ? <FaRegEye /> : <FaRegEyeSlash />}
            </button>
            <button
              className={styles.suspendedInvoicesBtn}
              onClick={() => setShowSuspendedInvoicesModal(true)}
              title="الفواتير المعلقة"
            >
              <FaBookmark />
              {suspendedInvoices.length > 0 && (
                <span className={styles.badge}>{suspendedInvoices.length}</span>
              )}
            </button>
            <button
              className={styles.sallesBtn}
              onClick={() => setOpenSalles(true)}
            >
              فتح البيع
            </button>
            <button className={styles.closeDay} onClick={() => setShowCloseDayConfirm(true)}>
              تقفيل اليوم
            </button>
          </div>
        </div>

        <StatsCards
          invoices={filteredInvoices}
          totalMasrofat={totalMasrofat}
          totalMasrofatWithReturn={totalMasrofatWithReturn}
          isHidden={isHidden}
          userName={userName}
          onTopEmployeeClick={handleTopEmployeeClick}
          isWholesale={isWholesale}
          openPayments={openPayments}
        />

        <InvoiceList
          invoices={filteredInvoices}
          searchTerm={searchClient}
          onSelect={setSelectedInvoice}
          selected={selectedInvoice}
          isHidden={isHidden}
          formatDate={formatDate}
        />
      </div>

      <CartSidebar
        isOpen={openSalles}
        onClose={() => setOpenSalles(false)}
        cart={cart}
        products={products}
        offers={offers}
        productSource={productSource}
        onProductSourceChange={setProductSource}
        searchCode={searchCode}
        onSearchChange={setSearchCode}
        onDeleteInvoice={() => setShowDeleteInvoiceConfirm(true)}
        onSuspendInvoice={() => setShowSuspendModal(true)}
        onAddToCart={handleAddToCart}
        onUpdateQuantity={handleQtyChange}
        onRemoveItem={handleRemoveFromCart}
        subtotal={subtotal}
        profit={profit}
        finalTotal={finalTotal}
        appliedDiscount={appliedDiscount}
        onOpenClientModal={() => setShowClientPopup(true)}
        isSaving={isSaving}
        isWholesale={isWholesale}
        collectedAmount={collectedAmount}
        onCollectedChange={setCollectedAmount}
      />

      {selectedInvoice && (
        <InvoiceDetails
          invoice={selectedInvoice}
          onClose={() => {
            setSelectedInvoice(null);
          }}
          onPrint={handlePrintInvoice}
          onReturn={handleReturn}
          returningItemsState={returningItemsState}
          userName={userName}
        />
      )}

      <ClientModal
        isOpen={showClientPopup}
        onClose={() => setShowClientPopup(false)}
        onSave={handleSaveInvoice}
        employees={employees}
        selectedEmployee={selectedEmployee}
        onEmployeeChange={setSelectedEmployee}
        isSaving={isSaving}
        isWholesale={isWholesale}
        customers={wholesaleCustomers}
        invoiceTotal={finalTotal}
        collectedAmount={collectedAmount}
      />

      <VariantModal
        isOpen={showVariantPopup}
        onClose={() => {
          setShowVariantPopup(false);
          setVariantProduct(null);
          setSearchCode(""); // مسح الحقل عند إغلاق الـ modal
        }}
        product={variantProduct}
        onAddToCart={handleAddToCart}
        db={db}
        doc={doc}
        getDoc={getDoc}
      />

      <PriceModal
        isOpen={showPricePopup}
        onClose={() => {
          setShowPricePopup(false);
          setVariantProduct(null);
          setSearchCode(""); // مسح الحقل عند إغلاق الـ modal
        }}
        product={variantProduct}
        onAddToCart={handleAddToCart}
      />

      <ConfirmModal
        isOpen={showCloseDayConfirm}
        onClose={() => setShowCloseDayConfirm(false)}
        title="تقفيل اليوم"
        message="هل أنت متأكد أنك تريد تقفيل اليوم؟"
        onConfirm={handleCloseDay}
        confirmText="تأكيد التقفيل"
        type="warning"
      />

      <ConfirmModal
        isOpen={showDeleteInvoiceConfirm}
        onClose={() => setShowDeleteInvoiceConfirm(false)}
        title="مسح السلة"
        message="هل أنت متأكد أنك تريد مسح السلة بالكامل؟ سيتم حذف جميع المنتجات من السلة."
        onConfirm={handleDeleteInvoice}
        confirmText="مسح السلة"
        type="danger"
      />

      <PasswordModal
        isOpen={showPasswordModal}
        onClose={() => setShowPasswordModal(false)}
        onConfirm={handlePasswordConfirm}
        title="إظهار الأرقام"
        message="أدخل كلمة المرور لإظهار الأرقام"
      />

      <SuspendInvoiceModal
        isOpen={showSuspendModal}
        onClose={() => setShowSuspendModal(false)}
        onConfirm={handleSuspendInvoice}
      />

      <SuspendedInvoicesModal
        isOpen={showSuspendedInvoicesModal}
        onClose={() => setShowSuspendedInvoicesModal(false)}
        suspendedInvoices={suspendedInvoices}
        onRestore={handleRestoreInvoice}
        onDelete={handleDeleteSuspendedInvoice}
      />

      <EmployeeStatsModal
        isOpen={showEmployeeStatsModal && PERMISSIONS.VIEW_TOP_EMPLOYEE(userName)}
        onClose={() => {
          setShowEmployeeStatsModal(false);
          setSelectedEmployeeStats(null);
        }}
        employeeName={selectedEmployeeStats?.name || ""}
        invoices={invoices}
        employees={employees}
      />
    </div>
  );
}

function Main() {
  return (
    <NotificationProvider>
      <MainContent />
    </NotificationProvider>
  );
}

export default Main;

