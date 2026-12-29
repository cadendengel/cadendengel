import { useContext, useEffect, useRef, useState } from 'react'
import { ClipsContext } from './clipsContext'

// The file is named only here, so nothing is requested before the first start.
const startClip = (video, clip, onRefused) => {
  if (!video.getAttribute('src')) video.src = clip;
  // Also rejected when a pause comes first; only a refused start needs the visitor.
  video.play()?.catch((error) => {
    if (error.name === 'NotAllowedError') onRefused();
  });
};

// When to try a refused or stopped clip again: the visitor's own actions, which browsers let start
// a clip, and the return to the page.
const RETRY_EVENTS = ['click', 'touchend', 'keydown', 'visibilitychange'];

// A short silent clip in place of a project's still picture. `children` is that picture,
// shown again when the clip cannot load or play. Clips start by themselves while they are on screen,
// also with reduced motion: the button is how a visitor stops them, and it stops them all.
function ProjectClip({ project, alt, behindPopup = false, children }) {
  const { clip, image, imageWidth, imageHeight } = project;
  const [inView, setInView] = useState(false);
  const [clips, setClips] = useContext(ClipsContext);
  const [stalled, setStalled] = useState(false); // should play, but the browser refused or stopped it
  const [failed, setFailed] = useState(false);
  const videoRef = useRef(null);
  const buttonRef = useRef(null);
  const wanted = inView && !behindPopup && !clips.paused;
  const showsPlay = clips.paused || (wanted && stalled);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const observer = new IntersectionObserver((entries) => setInView(entries.at(-1).isIntersecting));
    observer.observe(video);
    return () => observer.disconnect();
  }, [failed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (wanted) {
      startClip(video, clip, () => setStalled(true));
    } else {
      video.pause();
    }
  }, [wanted, clips, clip, failed]);

  useEffect(() => {
    if (!wanted || !stalled || failed) return;

    const retry = (e) => {
      // The button starts the clips itself.
      if (e.target instanceof Element && e.target.closest('.clip-toggle')) return;
      startClip(videoRef.current, clip, () => setStalled(true));
    };
    RETRY_EVENTS.forEach((name) => document.addEventListener(name, retry, true));
    return () => RETRY_EVENTS.forEach((name) => document.removeEventListener(name, retry, true));
  }, [wanted, stalled, clip, failed]);

  const handleToggle = (e) => {
    e.stopPropagation(); // the card opens the pop-up on a click
    setClips({ paused: !showsPlay });
    // Called here too, because browsers may allow play() only inside the press itself.
    if (showsPlay) startClip(videoRef.current, clip, () => setStalled(true));
  };

  // The browser can stop a clip by itself; `paused` is false again when it was restarted meanwhile.
  const handlePause = (e) => {
    if (wanted && e.currentTarget.paused) setStalled(true);
  };

  const handleError = () => {
    // The button goes away with the clip: keep the focus inside the same card or pop-up.
    if (document.activeElement === buttonRef.current) {
      buttonRef.current.closest('.modal-panel, .project-card')
        ?.querySelector('.modal-close, .project-details-btn')
        ?.focus({ preventScroll: true });
    }
    setFailed(true);
  };

  if (failed) return children;

  return (
    <>
      <video
        ref={videoRef}
        muted
        loop
        playsInline
        preload="none"
        poster={image}
        width={imageWidth}
        height={imageHeight}
        aria-label={alt}
        onPlay={() => setStalled(false)}
        onPause={handlePause}
        onError={handleError}
      />
      <button
        ref={buttonRef}
        type="button"
        className="clip-toggle"
        onClick={handleToggle}
        aria-label={showsPlay ? 'Play all clips' : 'Pause all clips'}
      >
        <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
          <path d={showsPlay ? 'M8 5v14l11-7z' : 'M6 5h4v14H6zM14 5h4v14h-4z'} />
        </svg>
      </button>
      <span className="clip-fade" aria-hidden="true" />
    </>
  );
}

export default ProjectClip
