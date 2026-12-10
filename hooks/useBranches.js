"use client";
import { useState, useEffect, useCallback } from "react";
import { collection, doc, onSnapshot, setDoc, getDoc, Timestamp } from "firebase/firestore";
import { db } from "@/app/firebase";

/**
 * بيانات الفروع (نوع الفرع: قطاعي / جملة / تصنيع)
 * محفوظة في Firestore: branches/{اسم الفرع} => { name, type, createdAt }
 */
export function useBranches() {
  const [branchTypes, setBranchTypes] = useState({});

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, "branches"),
      (snap) => {
        const map = {};
        snap.docs.forEach((d) => {
          map[d.id] = d.data().type || "";
        });
        setBranchTypes(map);
      },
      (err) => console.error("Error fetching branches:", err)
    );
    return () => unsub();
  }, []);

  // تغيير نوع فرع (أو تسجيله لو مش متسجل)
  const setBranchType = useCallback(async (name, type) => {
    const clean = (name || "").trim();
    if (!clean || !type) return;
    await setDoc(
      doc(db, "branches", clean),
      { name: clean, type, updatedAt: Timestamp.now() },
      { merge: true }
    );
  }, []);

  return { branchTypes, setBranchType };
}

// تسجيل فرع جديد بنوعه، من غير ما نغيّر نوع فرع متسجل قبل كده
export async function registerBranchIfNew(name, type) {
  const clean = (name || "").trim();
  if (!clean || !type) return;
  if (clean.includes("/")) throw new Error("اسم الفرع لا يمكن أن يحتوي على /");
  const ref = doc(db, "branches", clean);
  const snap = await getDoc(ref);
  if (snap.exists() && snap.data().type) return;
  await setDoc(ref, { name: clean, type, createdAt: Timestamp.now() }, { merge: true });
}
