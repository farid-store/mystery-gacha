"use client";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function CommunityImage({ imageKey, alt }: { imageKey: string; alt: string }) {
  const { user } = useAuth();
  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true, objectUrl = "";
    if (!user) { setSrc(""); return; }
    void user.getIdToken().then(token => fetch("/api/community/media?key=" + encodeURIComponent(imageKey), { headers: { Authorization: "Bearer " + token } }))
      .then(async response => {
        if (!response.ok) throw new Error("Gambar tidak dapat dimuat.");
        return response.blob();
      })
      .then(blob => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => { if (active) setSrc(""); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [user, imageKey]);
  return src ? <img src={src} alt={alt} loading="lazy" /> : <span className="community-image-loading" aria-label="Memuat gambar" />;
}
