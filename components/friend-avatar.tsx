"use client";
import { useState } from "react";

export function FriendAvatar({ name, src }: { name: string; src: string }) {
  const [failed, setFailed] = useState("");
  return (
    <span className="friend-avatar" aria-hidden>
      {src && src !== failed ? (
        <img
          src={src}
          loading="lazy"
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(src)}
        />
      ) : (
        Array.from(name)[0]
      )}
    </span>
  );
}
