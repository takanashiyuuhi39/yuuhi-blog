"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Music2,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { Playlist, Portrait } from "@/lib/community";

import { Mascot } from "./mascot";

export function FloatingTools({
  music,
  mascot,
}: {
  music: Playlist | null;
  mascot: Portrait | null;
}) {
  const router = useRouter();
  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const channel = new BroadcastChannel("yuuhi-interactions");
    channel.onmessage = () => router.refresh();
    return () => channel.close();
  }, [router]);
  const pathname = usePathname();
  const admin = pathname === "/admin" || pathname.startsWith("/admin/");
  return (
    <div hidden={admin}>
      {music?.tracks.length ? (
        <Player
          key={music.tracks.map((t) => t.audioUrl).join(",")}
          playlist={music}
        />
      ) : null}
      {mascot && !admin && (
        <Mascot
          key={[
            mascot.mascotMode,
            mascot.mascotUrl,
            mascot.live2dModelUrl,
            mascot.live2dLoadStrategy,
          ].join("|")}
          {...mascot}
        />
      )}
    </div>
  );
}

function clock(value: number) {
  return (
    Math.floor(value / 60) +
    ":" +
    String(Math.floor(value % 60)).padStart(2, "0")
  );
}
function Player({
  playlist: { tracks, collapsed, loop },
}: {
  playlist: Playlist;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [expanded, expand] = useState(!collapsed);
  const [index, select] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, mute] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: Event) {
      if (!panel.current?.contains(event.target as Node)) expand(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") expand(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);
  const track = tracks[index];
  function play(next = index) {
    const el = audio.current!;
    setError("");
    if (el.getAttribute("src") !== tracks[next].audioUrl) {
      setDuration(0);
      setTime(0);
      el.src = tracks[next].audioUrl;
    }
    select(next);
    void el.play().catch((e) => {
      if (e.name !== "AbortError") setError("播放失败，请检查格式或切换曲目。");
    });
  }
  function skip(delta: number) {
    const next = (index + delta + tracks.length) % tracks.length;
    if (next === index) audio.current!.currentTime = 0;
    play(next);
  }
  return (
    <div
      ref={panel}
      className="music-player surface-card"
      data-expanded={expanded}
      role="region"
      aria-label="音乐播放器"
    >
      <audio
        ref={audio}
        preload="none"
        loop={loop === "one"}
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onDurationChange={(e) =>
          setDuration(
            Number.isFinite(e.currentTarget.duration)
              ? e.currentTarget.duration
              : 0,
          )
        }
        onEnded={() => {
          if (loop === "all" || index < tracks.length - 1) skip(1);
          else setPlaying(false);
        }}
      />
      <div className="player-row">
        {expanded &&
          (track.coverUrl ? (
            <img src={track.coverUrl} alt="" />
          ) : (
            <Music2 size={18} />
          ))}
        {expanded && (
          <div className="player-track">
            <strong>{track.title}</strong>
            <span>{track.artist}</span>
          </div>
        )}
        {!expanded && (
          <button
            className="icon"
            aria-label={playing ? "暂停" : "播放"}
            onClick={() => (playing ? audio.current?.pause() : play())}
          >
            {playing ? <Pause /> : <Play />}
          </button>
        )}
        <button
          className="icon"
          aria-expanded={expanded}
          aria-label={expanded ? "收起歌单" : "展开歌单"}
          onClick={() => expand(!expanded)}
        >
          {expanded ? (
            <ChevronDown />
          ) : (
            <>
              <Music2 />
              <ChevronUp size={12} />
            </>
          )}
        </button>
      </div>
      {error && <p role="alert">{expanded ? error : "无法播放"}</p>}
      {expanded && (
        <>
          <div className="player-row">
            <span>{clock(time)}</span>
            <input
              type="range"
              aria-label="播放进度"
              min="0"
              max={duration}
              step="0.1"
              value={Math.min(time, duration)}
              disabled={!duration}
              onChange={(e) => {
                audio.current!.currentTime = e.target.valueAsNumber;
                setTime(e.target.valueAsNumber);
              }}
            />
            <span>{clock(duration)}</span>
          </div>
          <div className="player-row">
            <button
              aria-label="上一曲"
              className="icon"
              onClick={() => skip(-1)}
            >
              <SkipBack />
            </button>
            <button
              className="icon"
              aria-label={playing ? "暂停" : "播放"}
              onClick={() => (playing ? audio.current?.pause() : play())}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button
              aria-label="下一曲"
              className="icon"
              onClick={() => skip(1)}
            >
              <SkipForward />
            </button>
            <button
              aria-label={muted ? "取消静音" : "静音"}
              className="icon"
              onClick={() => {
                audio.current!.muted = !muted;
                mute(!muted);
              }}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <input
              aria-label="音量"
              type="range"
              value={muted ? 0 : volume}
              min="0"
              max="1"
              step="0.01"
              onChange={(e) => {
                const v = e.target.valueAsNumber;
                audio.current!.volume = v;
                audio.current!.muted = false;
                mute(false);
                setVolume(v);
              }}
            />
          </div>
          <ol>
            {tracks.map((t, i) => (
              <li key={t.id}>
                <button
                  aria-current={i === index ? "true" : undefined}
                  onClick={() => play(i)}
                >
                  {i + 1}　{t.title}
                  {t.artist && " · " + t.artist}
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
