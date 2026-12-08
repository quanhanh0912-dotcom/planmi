"use client";

import { useEffect } from "react";
import { useStore } from "@/store/store";
import { useToast } from "@/components/ui/toast";
import { reportMyBalance } from "@/lib/admin";

const SEEN_KEY = "planmi:coin-adj-seen";

/**
 * Chạy ngầm khi đã đăng nhập:
 *  • báo số dư xu lên máy chủ (để admin xem trong trang Quản trị)
 *  • thông báo khi admin vừa cộng / trừ xu
 */
export function AdminSideEffects() {
  const { mode, user, ready, derived, data } = useStore();
  const toast = useToast();
  const uid = mode === "account" ? user?.id : null;
  const balance = derived.balance;

  useEffect(() => {
    if (!uid || !ready) return;
    const t = setTimeout(() => void reportMyBalance(balance), 3000);
    return () => clearTimeout(t);
  }, [uid, ready, balance]);

  const adjustments = data.coinAdjustments;
  useEffect(() => {
    if (!uid || !ready) return;
    const key = `${SEEN_KEY}:${uid}`;
    const seen = localStorage.getItem(key);
    const sorted = [...adjustments].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const latest = sorted.at(-1)?.createdAt ?? "";
    if (seen === null) {
      // lần đầu trên thiết bị này: chỉ ghi mốc, không thông báo lại lịch sử cũ
      localStorage.setItem(key, latest);
      return;
    }
    const fresh = sorted.filter((a) => a.createdAt > seen);
    if (!fresh.length) return;
    localStorage.setItem(key, latest);
    for (const a of fresh.slice(-3)) {
      toast(
        a.amount > 0
          ? { kind: "success", title: `Bạn vừa được tặng ${a.amount} xu 🎉`, description: a.reason || "Quà từ Planmi" }
          : { kind: "info", title: `Bạn bị trừ ${-a.amount} xu`, description: a.reason || "Điều chỉnh từ quản trị viên" },
      );
    }
  }, [uid, ready, adjustments, toast]);

  return null;
}
