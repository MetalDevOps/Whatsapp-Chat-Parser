import { useRef, useState, useEffect, useCallback } from 'react';
import { PlayIcon, PauseIcon, FullscreenIcon, VolumeIcon, VolumeMuteIcon } from '../Icons';

interface Props {
  src: string;
  compact?: boolean;
  onExpand?: (src: string) => void;
}

function formatDuration(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function VideoPlayerCustom({ src, compact, onExpand }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout>>();

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onLoadedMetadata = () => setDuration(video.duration);
    const onTimeUpdate = () => setCurrentTime(video.currentTime);
    const onEnded = () => {
      setPlaying(false);
      setStarted(false);
      setCurrentTime(0);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);

    video.addEventListener('loadedmetadata', onLoadedMetadata);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('ended', onEnded);
    video.addEventListener('play', onPlay);
    video.addEventListener('pause', onPause);

    return () => {
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('play', onPlay);
      video.removeEventListener('pause', onPause);
    };
  }, []);

  // Controls are visible when: paused, or hovering/recently active while playing
  const controlsVisible = started && (!playing || hovering);

  const scheduleHide = useCallback(() => {
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      setHovering(false);
    }, 3000);
  }, []);

  const revealControls = useCallback(() => {
    setHovering(true);
    scheduleHide();
  }, [scheduleHide]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing) {
      video.pause();
    } else {
      void video.play();
      setStarted(true);
      revealControls();
    }
  }, [playing, revealControls]);

  const handleSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;
    const time = Number(e.target.value);
    video.currentTime = time;
    setCurrentTime(time);
  }, []);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }, []);

  const handleExpand = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (onExpand) {
      videoRef.current?.pause();
      onExpand(src);
    } else {
      // Fallback to native fullscreen if no onExpand handler
      const video = videoRef.current;
      if (video?.requestFullscreen) {
        void video.requestFullscreen();
      }
    }
  }, [onExpand, src]);

  const handleContainerClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if ((e.target as HTMLElement).closest('.video-controls')) return;
    togglePlay();
  }, [togglePlay]);

  const handleMouseMove = useCallback(() => {
    if (started) revealControls();
  }, [started, revealControls]);

  const handleMouseLeave = useCallback(() => {
    if (playing) {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(() => setHovering(false), 800);
    }
  }, [playing]);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      className={`video-player-custom${compact ? ' video-player-compact' : ''}`}
      onClick={handleContainerClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <video
        ref={videoRef}
        src={src}
        preload="metadata"
        playsInline
      />

      {/* Play overlay — shown when not started */}
      {!started && (
        <div className="video-play-overlay">
          <button className="video-play-overlay-btn" type="button">
            <PlayIcon size={compact ? 28 : 40} />
          </button>
          {duration > 0 && (
            <span className="video-duration-badge">{formatDuration(duration)}</span>
          )}
        </div>
      )}

      {/* Controls bar — progress on top, buttons below */}
      {started && (
        <div className={`video-controls${controlsVisible ? ' visible' : ''}`}>
          <div className="video-progress-wrapper">
            <input
              type="range"
              className="video-progress"
              min={0}
              max={duration || 0}
              step={0.1}
              value={currentTime}
              onChange={handleSeek}
              onClick={e => e.stopPropagation()}
              style={{ '--progress': `${progress}%` } as React.CSSProperties}
            />
          </div>
          <div className="video-controls-row">
            <button className="video-ctrl-btn" onClick={(e) => { e.stopPropagation(); togglePlay(); }} type="button">
              {playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
            </button>
            <span className="video-time">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
            <div className="video-controls-right">
              <button className="video-ctrl-btn" onClick={(e) => { e.stopPropagation(); toggleMute(); }} type="button">
                {muted ? <VolumeMuteIcon size={18} /> : <VolumeIcon size={18} />}
              </button>
              <button className="video-ctrl-btn" onClick={handleExpand} type="button" title="Expandir">
                <FullscreenIcon size={18} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
