"use client";

import { CommunityGate, useSyncStats } from "@/components/community/shared";
import { ProfileView } from "@/components/community/profile-view";
import type { ProfileCard } from "@/lib/community";

export default function MyProfilePage() {
  return (
    <div className="mx-auto max-w-5xl">
      <CommunityGate feature="Hồ sơ cá nhân">{(me) => <Mine me={me} />}</CommunityGate>
    </div>
  );
}

function Mine({ me }: { me: ProfileCard }) {
  useSyncStats(me);
  return <ProfileView username={me.username} me={me} />;
}
