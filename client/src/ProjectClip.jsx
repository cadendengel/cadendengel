import { useEffect, useRef, useState } from 'react'

// The file is named only here, so nothing is requested before the first start.
const startClip = (video, clip) => {
  if (!video.getAttribute('src')) video.src = clip;
  // Rejected when the browser refuses autoplay or a pause comes first: the still picture stays.
  video.play()?.catch(() => {});
};

// A short silent clip in place of a project's still picture. `children` is that picture,
// shown again when the clip cannot load or play.
function ProjectClip({ project, alt, behindPopup = false, children }) {
  const { clip, title, image, imageWidth, imageHeight } = project;
  const [inView, setInView] = useState(false);
  const [choice, setChoice] = useState(null); // what the visitor pressed: 'play', 'pause' or nothing yet
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const videoRef = useRef(null);
  const buttonRef = useRef(null);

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

    const wanted = choice
      ? choice === 'play'
      : !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (inView && !behindPopup && wanted) {
      startClip(video, clip);
    } else {
      video.pause();
    }
  }, [inView, behindPopup, choice, clip, failed]);

  const handleToggle = (e) => {
    e.stopPropagation(); // the card opens the pop-up on a click
    setChoice(playing ? 'pause' : 'play');
    // Called here too, because browsers may allow play() only inside the press itself.
    if (playing) {
      videoRef.current.pause();
    } else {
      startClip(videoRef.current, clip);
    }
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
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={handleError}
      />
      <button
        ref={buttonRef}
        type="button"
        className="clip-toggle"
        onClick={handleToggle}
        aria-label={`${playing ? 'Pause' : 'Play'} the ${title} clip`}
      >
        <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
          <path d={playing ? 'M6 5h4v14H6zM14 5h4v14h-4z' : 'M8 5v14l11-7z'} />
        </svg>
      </button>
      <span className="clip-fade" aria-hidden="true" />
    </>
  );
}

export default ProjectClip
