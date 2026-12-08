"use client";

import { use } from "react";
import { CommunityGate } from "@/components/community/shared";
import { ProfileView } from "@/components/community/profile-view";

export default function UserPage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = use(params);
  return (
    <div className="mx-auto max-w-5xl">
      <CommunityGate feature="Hồ sơ cộng đồng">{(me) => <ProfileView username={decodeURIComponent(username).toLowerCase()} me={me} />}</CommunityGate>
    </div>
  );
}
