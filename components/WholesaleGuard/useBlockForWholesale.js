"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentBranchType } from "@/hooks/useBranches";

/**
 * الصفحات دي مش متاحة في فروع الجملة (فواتير البضاعة / الوارد / العروض)
 * لو المستخدم فرعه جملة بيتحول للصفحة الرئيسية
 */
export function useBlockForWholesale() {
  const router = useRouter();
  const branchType = useCurrentBranchType();
  const blocked = branchType === "wholesale";

  useEffect(() => {
    if (blocked) router.replace("/");
  }, [blocked, router]);

  return blocked;
}
