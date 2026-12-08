"use client";

import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { Card, EmptyState } from "@/components/ui/primitives";
import { CommunityGate, Spinner } from "@/components/community/shared";
import { joinRoomByCode } from "@/lib/community";

export default function JoinRoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  return (
    <div className="mx-auto max-w-xl">
      <CommunityGate feature="Phòng học chung">{() => <Joining code={code} />}</CommunityGate>
    </div>
  );
}

function Joining({ code }: { code: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    joinRoomByCode(decodeURIComponent(code))
      .then((id) => router.replace(`/rooms/${id}`))
      .catch((e) => setError((e as Error).message));
  }, [code, router]);
  if (error)
    return (
      <Card>
        <EmptyState icon={<KeyRound />} title="Không vào được phòng" description={error} />
      </Card>
    );
  return <Spinner />;
}
