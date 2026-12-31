import { Fragment, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import factoryNumbers from 'virtual:factory-numbers'
import FactoryStats from './FactoryStats'
import ProjectClip from './ProjectClip'
import { ClipsContext } from './clipsContext'
import { pickHomepageProjects } from './homepageProjects'
import './App.css'

// Optional `clip`: the path of a short silent H.264 .mp4 under /img/, at most 2 MB. It plays in place
// of the project's image, so it needs an image too: that is its poster and its fallback.
// eslint-disable-next-line react-refresh/only-export-components
export const projects = [
  {
    id: 'meal-prep-pantry',
    title: 'Meal Prep Pantry',
    summary: 'A meal builder that tracks macros and cost using real grocery store product data.',
    tech: ['React', 'Vite', 'Node.js', 'Vercel Serverless', 'MongoDB Atlas', 'Tesseract.js', 'JWT', 'Vitest', 'Playwright'],
    keyFeatures: ['Save an ingredient once, reuse it in any meal', 'Scan a nutrition label or look up a barcode', 'Macros per meal and per serving', 'Tracks what each meal costs', 'Shopping list grouped by store'],
    challenge: 'Nutrition labels come in a lot of layouts, and OCR text comes out messy. Getting the right numbers out of all of them took a lot of parser work.',
    demoLink: 'https://meal-prep-pantry.vercel.app/',
    repoLink: 'https://github.com/cadendengel/meal-prep-pantry/',
    image: '/img/meal-prep-pantry-preview.jpg',
    imageWidth: 1600,
    imageHeight: 800,
    imageAlt: "Meal Prep Pantry's list of nine meals such as Chicken Burrito Bowls and Turkey Chili, then a closer look at one meal's calories, macros and cost per serving, its servings changed from 4 to 6 and saved, and the new numbers on that meal in the list",
    clip: '/img/meal-prep-pantry-preview.mp4'
  },
  {
    id: 'caughtondash',
    title: 'CaughtOnDash',
    summary: 'A dashcam upload and feed app with comments, likes and AI video analysis.',
    tech: ['Django', 'React', 'Vite', 'PostgreSQL (Supabase)', 'Clerk'],
    keyFeatures: ['Upload clips as public, unlisted or private', 'Comments, replies and likes', 'Search by title, description or tag', 'AI tags what it sees, like cars, trucks and traffic lights', 'Analysis status updates live on the page'],
    challenge: "The video analysis doesn't run on the web server. A desktop worker on my own PC picks up approved videos, analyzes them and sends the results back. If it stops halfway, the site has to notice so the video can be queued again.",
    repoLink: 'https://github.com/cadendengel/CaughtOnDash',
    clip: '/img/caughtondash-preview.mp4',
    image: '/img/caughtondash-preview.jpg',
    imageWidth: 1600,
    imageHeight: 800,
    imageAlt: 'CaughtOnDash feed with dashcam videos of a snowy road, a rainy road and a bridge, then a search for bus that finds one video: it opens with the summary the app wrote and a list of what was seen and when, and a click on the time next to bus jumps the video to a bus on a city street'
  },
  {
    id: 'factory',
    title: 'Software Factory',
    summary: `My own system of planner, builder and tester agents that takes a card from idea to a merged, released change. Over ${factoryNumbers.mergedPrs} merged pull requests across ${factoryNumbers.projects} projects since Dec 12, 2026. The code is private, but I'm happy to walk through it.`,
    tech: ['Claude Code', 'AI Agents', 'Python', 'SQLite', 'GitHub Actions'],
    keyFeatures: ['Turns each request into small tasks with clear acceptance criteria', 'Builder agents write the change and open the pull request', 'Separate tester agents check every criterion, then try to break it', 'Asks me before anything risky', 'Daily release, with the deploy watched afterwards'],
    challenge: "Agents sometimes say something works when it doesn't. So the agent that builds a change never signs off on it. A separate tester checks it against the criteria, and another one tries to prove it wrong before it can merge.",
    clip: '/img/software-factory-preview.mp4',
    image: '/img/software-factory-preview.jpg',
    imageWidth: 1600,
    imageHeight: 800,
    imageAlt: 'Task board of the software factory with example tasks: autodev and autoqa work on several at once, and tasks move from Ready to In Progress, to QA and to Live'
  },
  {
    id: 'pricewatch',
    title: 'PriceWatch',
    summary: 'A personal AI agent that tracks prices on any product I add across eBay, Amazon and other stores, checks Facebook Marketplace when I ask, then uses Claude to summarize the deals and chart prices.',
    tech: ['Claude Code', 'AI Agents', 'Python', 'eBay API', 'RSS', 'Claude Artifacts', 'Windows Task Scheduler', 'GitHub Actions'],
    keyFeatures: ['Checks eBay and Slickdeals every hour during the day', 'Checks Amazon and other stores in a full sweep once a day', 'Checks Facebook Marketplace only when I ask, not automatically', 'Throws out broken, bid-only and out-of-stock listings', "Tracks what my old PC's parts are worth, about every 10 minutes", 'Dashboard with price charts and written reports'],
    challenge: "Most deals aren't real deals. For-parts listings, ended auctions, out-of-stock items, and old parts all show up. I gave the agent strict rules so the charts only show listings I could actually buy when it checked.",
    image: '/img/pricewatch-preview.jpg',
    imageWidth: 1600,
    imageHeight: 800,
    imageAlt: 'Time lapse of the PriceWatch dashboard over one week: used prices of the parts in two PCs change, and their totals and graphs move with them',
    clip: '/img/pricewatch-preview.mp4'
  },
  {
    id: 'fibersync',
    title: 'FiberSync',
    summary: 'A real-time chat app with channels and DMs. Built with two and a half classmates.',
    tech: ['React', 'Python', 'Flask', 'Socket.IO', 'MongoDB', 'Firebase Hosting', 'Render', 'Jest', 'Pytest'],
    keyFeatures: ['Messages show up for everyone in real time', 'Channels and DMs', 'Salted, hashed passwords', 'Tests on the frontend and backend'],
    challenge: 'We started with regular API calls and moved to WebSockets so updates showed up live. Keeping messages in order got tricky, and so did reconnecting after a dropped connection.',
    role: 'I set up the MongoDB backend and its hosting. I built login and sessions with salted password hashing. I also added message editing, live user status, and auto-reconnect, plus the backend tests.',
    demoLink: 'https://fibersync-fd2e2.web.app/',
    repoLink: 'https://github.com/cadendengel/FiberSync/',
    image: '/img/fibersync-preview.jpg',
    clip: '/img/fibersync-preview.mp4',
    imageWidth: 1600,
    imageHeight: 800,
    imageAlt: 'FiberSync chat in real time: messages about a weekend hike arrive from different people, one gets a reaction, and a direct message goes back and forth'
  },
  {
    id: 'visionary',
    title: 'Visionary',
    summary: 'A camera on a pan/tilt mount that detects and tracks objects in real time with YOLOv8 and points a laser at them.',
    tech: ['Python', 'OpenCV', 'YOLOv8', 'DeepSORT', 'Arduino', 'Tkinter', 'OpenAI API', '3D Printing'],
    keyFeatures: ['Tracks multiple objects at once', 'Pan/tilt servos and a laser, run from an Arduino', 'Desktop control panel', 'Scene narration with the OpenAI API (never finished)'],
    challenge: 'Detection had to stay fast while the servos moved. If it lagged, the laser ended up behind the target.',
    role: 'I worked on the hardware side of the build. It was a four-person team project.',
    repoLink: 'https://github.com/CSC121-TXST/CS4398-Grp3-Visionary',
    image: '/img/visionary-preview.jpg',
    imageWidth: 720,
    imageHeight: 812,
    imageAlt: 'Pan/tilt camera and laser mount wired to a breadboard and an Arduino on a table'
  },
  {
    id: 'haystack',
    title: 'Haystack',
    summary: 'A tool I built that pulls public government data to find companies worth contacting.',
    tech: ['Python', 'SQLite', 'Public APIs', 'Claude Code'],
    keyFeatures: ['Scores every lead and shows why', 'Flags companies that just started hiring engineers', 'Uses only free public data'],
    challenge: 'Public data rarely says whether a company needs help. I wrote clear rules for who qualifies. Companies with no data get marked as unjudged, not rejected.',
    image: '/img/haystack-preview.jpg',
    imageWidth: 1600,
    imageHeight: 800,
    imageAlt: 'The program runs in a terminal: it scores 41,386 made-up companies, then lists the five best leads with their scores',
    clip: '/img/haystack-preview.mp4'
  },
  {
    id: 'mle',
    title: 'MLE Healthcare Extension',
    summary: 'Extended a research project that runs machine learning predictions on encrypted data, adding financial and academic datasets alongside healthcare.',
    tech: ['C#', '.NET', 'Microsoft SEAL', 'Windows Forms', 'Python', 'Scikit-learn', 'Pandas', 'NumPy'],
    keyFeatures: ['Runs predictions without decrypting the data', 'Healthcare model plus two new ones (financial and academic)', 'Desktop app that walks through each step'],
    challenge: 'Encrypted data limits what a model can do. New datasets had to be normalized first, and the model had to stay simple enough to run on encrypted values.',
    role: 'I tested a lot of different models locally to find one that would work on encrypted data. We ended up going with logistic regression.',
    repoLink: 'https://github.com/A-J21/Healthcare-Security-Analysis-MLE-Extension'
  },
];

const imageAltFor = (project) => project.imageAlt || `${project.title} screenshot`;

// The still picture as it is, or the project's clip with that picture as its fallback.
const withClip = (project, picture, behindPopup = false) => (project.clip
  ? <ProjectClip project={project} alt={imageAltFor(project)} behindPopup={behindPopup}>{picture}</ProjectClip>
  : picture);

const withModalClip = (project, picture) => (project.clip
  ? <div className="modal-clip" style={{ '--clip-ratio': project.imageWidth / project.imageHeight }}>{withClip(project, picture)}</div>
  : picture);

// Sets the order of the project cards; every project needs its id in this list. The homepage shows the
// first homepageProjectCount of them.
const projectOrder = ['factory', 'caughtondash', 'meal-prep-pantry', 'pricewatch', 'haystack', 'fibersync', 'visionary', 'mle'];
const homepageProjectCount = 5;

const projectsById = Object.fromEntries(projects.map((project) => [project.id, project]));
const allProjects = projectOrder.map((id) => projectsById[id]);
const homepageProjects = pickHomepageProjects(allProjects, homepageProjectCount);

const thenNow = {
  then: [
    { text: 'Built full-stack apps by hand in React, Node.js, Python, and MongoDB', projects: ['fibersync', 'meal-prep-pantry'] },
    { text: 'Built real-time object tracking in Python with YOLOv8 and Arduino', projects: ['visionary'] },
    { text: 'Added machine learning support to an encryption project in Python and C#', projects: ['mle'] },
    { text: 'Wrote C++ and Java for school and personal projects' },
    { text: 'Tested everything by hand and wrote every bug report myself' },
    { text: 'Deployed by hand and debugged with print statements' },
  ],
  now: [
    { text: 'Have AI agents write the code, with AI and human review' },
    { text: 'Handle QA for every client project at work, up to 274 tickets in a month with room for more', highlight: true },
    { text: `Run my own software factory, where AI agents have merged over ${factoryNumbers.mergedPrs} pull requests across ${factoryNumbers.projects} of my projects since Dec 12`, projects: ['factory', 'caughtondash'] },
    { text: 'Build tools and plugins that help agents do real work' },
    { text: 'Build data tools that pull from dozens of public sources', projects: ['haystack'] },
    { text: 'Run AI agents that work for me in the background', projects: ['pricewatch'] },
    { text: 'Automate deploys with CI/CD, serverless, and infrastructure as code', link: { label: 'this site', href: 'https://github.com/cadendengel/cadendengel' } },
  ],
};

const emailAddress = 'caden.d.dengel@gmail.com';
const mailtoLink = `mailto:${emailAddress}`;

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// Scrolls slower than the browser's built-in smooth scroll; resolves when it lands
const smoothScrollTo = (element, fixedDuration) => new Promise((resolve) => {
  if (!element) {
    resolve();
    return;
  }

  const startY = window.scrollY;
  const maxY = document.documentElement.scrollHeight - window.innerHeight;
  const headerHeight = document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0;
  const targetY = Math.max(Math.min(element.getBoundingClientRect().top + startY - headerHeight, maxY), 0);
  const distance = targetY - startY;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo(0, targetY);
    resolve();
    return;
  }

  if (Math.abs(distance) < 2) {
    window.scrollTo(0, targetY);
    resolve();
    return;
  }

  const duration = fixedDuration ?? Math.min(Math.max(Math.abs(distance) * 0.585, 675), 1170);
  const startTime = performance.now();

  const step = (now) => {
    const progress = Math.min((now - startTime) / duration, 1);
    window.scrollTo(0, startY + distance * easeInOutCubic(progress));
    if (progress < 1) {
      window.requestAnimationFrame(step);
    } else {
      resolve();
    }
  };

  window.requestAnimationFrame(step);
});

// Web Storage throws SecurityError (even on property access) when a browser blocks site storage.
const safeGetItem = (storageName, key) => {
  try {
    return window[storageName].getItem(key);
  } catch {
    return null;
  }
};

const safeSetItem = (storageName, key, value) => {
  try {
    window[storageName].setItem(key, value);
  } catch {
    // Storage is blocked or full: carry on without persisting.
  }
};

const safeRemoveItem = (storageName, key) => {
  try {
    window[storageName].removeItem(key);
  } catch {
    // Storage is blocked: nothing to remove.
  }
};

const getInitialTheme = () => {
  const storedTheme = safeGetItem('localStorage', 'theme');
  if (storedTheme === 'light' || storedTheme === 'dark') return storedTheme;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

function SiteHeader() {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    safeSetItem('localStorage', 'theme', theme);
  }, [theme]);

  return (
    <header className="site-header">
      <div className="container">
        <h1 className="brand">Caden Dengel</h1>
        <div className="controls">
          <a className="resume-link" href="/img/Caden_Dengel_Resume.pdf" target="_blank" rel="noopener">Resume</a>
          <button
            className="theme-toggle"
            onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
          >
            {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
          </button>
        </div>
      </div>
    </header>
  );
}

// The homepage's last card: one link to the page with every project.
function AllProjectsCard({ total }) {
  return (
    <a className="project-card all-projects-card" href="/projects.html" target="_blank" rel="noopener">
      <div className="project-image-wrap">
        <span className="project-image-placeholder">{total} projects</span>
      </div>
      <div className="project-card-body">
        <h4 className="project-title">All Projects</h4>
        <p className="project-summary">See all {total} projects on one page.</p>
        <span className="all-projects-label">See all projects →</span>
      </div>
    </a>
  );
}

// `children` come after the project cards, as the last items of the list.
function ProjectList({ projects, onOpen, popupOpen, children }) {
  return (
    <div className="project-list">
      {projects.map(p => (
        <article key={p.id} id={`project-${p.id}`} className="project-card" onClick={() => onOpen(p)}>
          <div className="project-image-wrap">
            {p.image
              ? withClip(p, <img src={p.image} width={p.imageWidth} height={p.imageHeight} alt={imageAltFor(p)} loading="lazy" onError={(e) => e.target.style.display = 'none'} />, popupOpen)
              : <span className="project-image-placeholder">{p.title}</span>}
            <div className="project-image-overlay">
              <span>Project Preview</span>
            </div>
          </div>
          <div className="project-card-body">
            <h4 className="project-title">{p.title}</h4>
            <p className="project-summary">{p.summary}</p>
            <button className="project-details-btn" aria-label={`View details for ${p.title}`}>View Details →</button>
          </div>
        </article>
      ))}
      {children}
    </div>
  );
}

// Holds the open project, and gives the focus back to what opened it.
function useProjectPopup() {
  const [selectedProject, setSelectedProject] = useState(null);
  const lastFocusedElementRef = useRef(null);

  const closeProjectDetails = () => {
    setSelectedProject(null);
    const focusTarget = lastFocusedElementRef.current;
    if (focusTarget && typeof focusTarget.focus === 'function') {
      window.requestAnimationFrame(() => {
        focusTarget.focus();
      });
    }
  };

  const openProjectDetails = (project) => {
    lastFocusedElementRef.current = document.activeElement;
    setSelectedProject(project);
  };

  return { selectedProject, openProjectDetails, closeProjectDetails };
}

function ProjectPopup({ project, onClose }) {
  const modalPanelRef = useRef(null);
  const modalCloseRef = useRef(null);

  const handleModalKeyDown = (event) => {
    if (event.key !== 'Tab') return;

    const panel = modalPanelRef.current;
    if (!panel) return;

    const focusable = panel.querySelectorAll(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
      return;
    }

    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  useEffect(() => {
    modalCloseRef.current?.focus();
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  // Apart from the effect above, so a new onClose does not move the focus.
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-panel"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleModalKeyDown}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`project-modal-title-${project.id}`}
        ref={modalPanelRef}
      >
        <button ref={modalCloseRef} className="modal-close" onClick={onClose} aria-label="Close details">✕</button>
        <h3 id={`project-modal-title-${project.id}`} className="modal-title">{project.title}</h3>
        <p className="modal-summary">{project.summary}</p>

        {project.image && withModalClip(project, (
          <img className="modal-image" src={project.image} width={project.imageWidth} height={project.imageHeight} alt={imageAltFor(project)} onError={(e) => e.target.style.display = 'none'} />
        ))}

        <div className="modal-section">
          <h4>Tech Stack</h4>
          <div className="project-tech">
            {project.tech.map(t => <span key={t} className="tech-badge">{t}</span>)}
          </div>
        </div>

        <div className="modal-section">
          <h4>Key Features</h4>
          <ul className="project-features">
            {project.keyFeatures.map((f, i) => <li key={i}>{f}</li>)}
          </ul>
        </div>

        <div className="modal-section">
          <h4>Challenge</h4>
          <p className="modal-challenge">{project.challenge}</p>
        </div>

        {project.role && (
          <div className="modal-section">
            <h4>My Part</h4>
            <p className="modal-challenge">{project.role}</p>
          </div>
        )}

        {(project.demoLink || project.repoLink) && (
          <div className="modal-section">
            <h4>Links</h4>
            <div className="modal-links">
              {project.demoLink && (
                <a href={project.demoLink} target="_blank" rel="noreferrer" className="modal-link-btn modal-link-demo">Live Demo →</a>
              )}
              {project.repoLink && (
                <a href={project.repoLink} target="_blank" rel="noreferrer" className="modal-link-btn modal-link-github">GitHub →</a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function SiteFooter({ emailNudgeKey = 0, onEmailNudgeEnd }) {
  return (
    <footer className="site-footer" id="contact">
      <div className="container footer-content">
        <div className="footer-contact">
          <span className="footer-label">Get In Touch</span>
          <span className="footer-email-wrap">
            {emailNudgeKey > 0 && (
              <span
                key={emailNudgeKey}
                className="email-nudge"
                role="status"
                onAnimationEnd={(e) => {
                  if (e.animationName === 'email-nudge-life' || e.animationName === 'email-nudge-fade') onEmailNudgeEnd();
                }}
              >
                Send me an email here!
              </span>
            )}
            <a className="footer-email" href={mailtoLink}>{emailAddress}</a>
          </span>
        </div>
        <div className="footer-location">
          DFW, Austin, and San Antonio, TX
        </div>
        <small>© {new Date().getFullYear()} Caden Dengel. All rights reserved.</small>
      </div>
    </footer>
  );
}

function HomePage() {
  const { selectedProject, openProjectDetails, closeProjectDetails } = useProjectPopup();
  const [emailNudgeKey, setEmailNudgeKey] = useState(0);
  const [rawPageLoadCount, setRawPageLoadCount] = useState(null);
  const [uniqueSessionCount, setUniqueSessionCount] = useState(null);
  const [isTrafficLoading, setIsTrafficLoading] = useState(true);
  const [showTrafficFallback, setShowTrafficFallback] = useState(false);
  const [trafficUpdatedAt, setTrafficUpdatedAt] = useState('');
  const heroRef = useRef(null);
  const uniqueTechCount = new Set(projects.flatMap((project) => project.tech)).size;
  const portfolioSnapshot = [
    { label: 'Projects', value: allProjects.length.toLocaleString() },
    { label: 'Technologies Used', value: uniqueTechCount.toLocaleString() },
  ];

  useEffect(() => {
    let isMounted = true;
    const counterNamespace = 'cadendengel-portfolio';
    const rawPageLoadCounterName = 'website-page-loads';
    const uniqueSessionCounterName = 'website-unique-sessions';
    const pageLoadGuardKey = '__cadendengelPortfolioRawLoadCounted__';
    const sessionTimestampStorageKey = '__cadendengelPortfolioSessionTimestamp__';
    const sessionWindowMs = 30 * 60 * 1000;
    const counterApiBase = '/api/counter';

    const requestCounter = async (counterName, shouldIncrement) => {
      const counterPath = shouldIncrement ? `${counterName}/up` : `${counterName}/`;
      const endpoint = `${counterApiBase}/v1/${counterNamespace}/${counterPath}`;

      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`Counter request failed: ${response.status}`);
      }

      return response.json();
    };

    const parseCounterValue = (counterResponse) => {
      const rawValue = counterResponse?.value;
      const parsedValue = Number.parseInt(String(rawValue ?? ''), 10);
      return Number.isFinite(parsedValue) ? parsedValue : null;
    };

    const trackVisit = async () => {
      const hasCountedRawLoad = window[pageLoadGuardKey] === true;
      const shouldIncrementRawLoad = !hasCountedRawLoad;

      const now = Date.now();
      const previousSessionTimestamp = Number.parseInt(
        String(safeGetItem('sessionStorage', sessionTimestampStorageKey) ?? ''),
        10
      );
      const hasActiveSession = Number.isFinite(previousSessionTimestamp)
        && now - previousSessionTimestamp < sessionWindowMs;
      const shouldIncrementUniqueSession = !hasActiveSession;

      if (shouldIncrementRawLoad) {
        window[pageLoadGuardKey] = true;
      }

      safeSetItem('sessionStorage', sessionTimestampStorageKey, String(now));

      try {
        const [rawPageLoadSettled, uniqueSessionSettled] = await Promise.allSettled([
          requestCounter(rawPageLoadCounterName, shouldIncrementRawLoad),
          requestCounter(uniqueSessionCounterName, shouldIncrementUniqueSession),
        ]);

        const rawPageLoadFailed = rawPageLoadSettled.status === 'rejected';
        const uniqueSessionFailed = uniqueSessionSettled.status === 'rejected';

        if (shouldIncrementRawLoad && rawPageLoadFailed) {
          delete window[pageLoadGuardKey];
        }

        if (shouldIncrementUniqueSession && uniqueSessionFailed) {
          safeRemoveItem('sessionStorage', sessionTimestampStorageKey);
        }

        if (isMounted) {
          const parsedRawPageLoadCount = rawPageLoadFailed ? null : parseCounterValue(rawPageLoadSettled.value);
          const parsedUniqueSessionCount = uniqueSessionFailed ? null : parseCounterValue(uniqueSessionSettled.value);
          const shouldShowFallbackSnapshot = parsedRawPageLoadCount === null || parsedUniqueSessionCount === null;

          setRawPageLoadCount(shouldShowFallbackSnapshot ? null : parsedRawPageLoadCount);
          setUniqueSessionCount(shouldShowFallbackSnapshot ? null : parsedUniqueSessionCount);
          setTrafficUpdatedAt(shouldShowFallbackSnapshot ? '' : new Date().toLocaleString());
          setShowTrafficFallback(shouldShowFallbackSnapshot);
        }
      } finally {
        if (isMounted) {
          setIsTrafficLoading(false);
        }
      }
    };

    trackVisit();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let frameId = null;

    const updateScrollProgress = () => {
      const progress = Math.min(window.scrollY / 420, 1);
      heroRef.current?.style.setProperty('--hero-scroll', String(progress));
      frameId = null;
    };

    const handleScroll = () => {
      if (frameId !== null) return;
      frameId = window.requestAnimationFrame(updateScrollProgress);
    };

    updateScrollProgress();
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      if (frameId !== null) {
        window.cancelAnimationFrame(frameId);
      }
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const handleViewWorkClick = (e) => {
    e.preventDefault();
    // Target the heading, not the section: the section's padding and the h3's margin sit above it
    smoothScrollTo(document.querySelector('#projects h3') ?? document.getElementById('projects'));
  };

  const handleGetInTouchClick = async (e) => {
    e.preventDefault();
    await smoothScrollTo(document.getElementById('contact'), 1000);
    setEmailNudgeKey((key) => key + 1);
  };

  const handleProjectLinkClick = (e, projectId) => {
    e.preventDefault();
    openProjectDetails(projectsById[projectId]);
  };

  const renderThenNowRefs = (item) => {
    if (item.link) {
      return (
        <span className="then-now-project">
          {' → '}
          <a href={item.link.href} target="_blank" rel="noreferrer">{item.link.label}</a>
        </span>
      );
    }
    if (!item.projects) return null;

    return (
      <span className="then-now-project">
        {' → '}
        {item.projects.map((projectId, i) => (
          <Fragment key={projectId}>
            {i > 0 && ', '}
            <a href={`#project-${projectId}`} onClick={(e) => handleProjectLinkClick(e, projectId)}>{projectsById[projectId].title}</a>
          </Fragment>
        ))}
      </span>
    );
  };

  return (
    <div className="site-wrap">
      <a href="#main-content" className="skip-link">Skip to main content</a>

      <SiteHeader />

      <main id="main-content">
        <section className="hero" ref={heroRef}>
          <div className="container hero-grid">
            <div className="hero-text">
              <p className="hero-kicker">Software Engineer &amp; QA</p>
              <h2 className="hero-headline">
                Hi, I&apos;m <span>Caden Dengel</span>.
                <br />
                I build and test software with AI agents.
              </h2>
              <p className="lead">I build full-stack apps and the infrastructure that runs them. These days I build most of it with AI agents, and then I make sure it actually works.</p>
              <p className="lead">At work I built an AI QA assistant, and with it I took over QA for all of our projects. I've QA'd 973 tickets in six months, up to 274 in a month, and I give 93% of our client QA verdicts. On the automated side, it QA'd about 2,300 internal tickets in 11 weeks with no one in the loop.</p>
              <div className="hero-meta">
                <span className="location">DFW, Austin, and San Antonio, TX</span>
              </div>
              <p>
                <a className="primary-btn" href="#projects" onClick={handleViewWorkClick}>View My Work</a>
                <a className="secondary-btn" href="#contact" onClick={handleGetInTouchClick}>Get In Touch</a>
              </p>
              <p className="socials">
                <a href="https://linkedin.com/in/cadendengel" target="_blank" rel="noreferrer">LinkedIn</a>
                {' '}•{' '}
                <a href="https://github.com/cadendengel" target="_blank" rel="noreferrer">GitHub</a>
              </p>
            </div>

            <div className="hero-image">
              <div className="hero-image-shell">
                <img src="/img/Profile_Picture.jpg" width="800" height="1202" alt="Caden Dengel professional headshot" loading="eager" />
              </div>
            </div>
          </div>
        </section>

        <section id="skills" className="container skills">
          <h3>How I Work</h3>
          <div className="then-now-grid">
            <div className="skill-category">
              <h4>Where I started</h4>
              <ul className="then-now-list">
                {thenNow.then.map(item => (
                  <li key={item.text}>
                    {item.text}
                    {renderThenNowRefs(item)}
                  </li>
                ))}
              </ul>
            </div>
            <div className="skill-category">
              <h4>What I do now</h4>
              <ul className="then-now-list">
                {thenNow.now.map(item => (
                  <li key={item.text} className={item.highlight ? 'then-now-highlight' : undefined}>
                    {item.text}
                    {renderThenNowRefs(item)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="projects" className="container projects">
          <h3>Projects</h3>
          <ProjectList projects={homepageProjects.shown} onOpen={openProjectDetails} popupOpen={Boolean(selectedProject)}>
            {homepageProjects.showLinkCard && <AllProjectsCard total={allProjects.length} />}
          </ProjectList>
        </section>

        {selectedProject && <ProjectPopup project={selectedProject} onClose={closeProjectDetails} />}

        <FactoryStats />

        <section className="about">
          <div className="container about-layout">
            <div className="about-content">
              <h3>About Me</h3>
              <p>I graduated from Texas State University with a CS degree in December 2025. I started out as a full-stack developer, mostly React, Node.js, Python, and MongoDB, plus C++ and Java from school and side projects.</p>
              <p>Now I&apos;m a software engineer focused on QA, and I don&apos;t write much code by hand anymore. Since I work with AI agents, I&apos;m not tied to one stack. I can work in whatever framework or language a project uses.</p>
              <p>I want to see how much I can hand off to agents, and I build whatever tools I need along the way. I&apos;ve also built my own software factory, where AI agents plan, build and test changes to my projects while I set the direction. If something turns out useful, I clean it up and share it.</p>
              <p>Outside of work, I like building PCs and messing with hardware. I built PriceWatch to find deals on parts for my current PC, and now it tracks just about anything. I also like to play guitar, work out, read, and cook.</p>
            </div>

            <aside className="traffic-card" aria-live="polite">
              <p className="traffic-label">{showTrafficFallback ? 'Portfolio Snapshot' : 'Website Traffic'}</p>
              {!showTrafficFallback && (
                <>
                  <div className="traffic-metrics">
                    <div className="traffic-metric">
                      <p className="traffic-metric-label">Raw Page Loads</p>
                      <p className="traffic-value">
                        {isTrafficLoading && 'Loading...'}
                        {!isTrafficLoading && rawPageLoadCount !== null && rawPageLoadCount.toLocaleString()}
                        {!isTrafficLoading && rawPageLoadCount === null && '--'}
                      </p>
                    </div>
                    <div className="traffic-metric">
                      <p className="traffic-metric-label">Unique Sessions</p>
                      <p className="traffic-value">
                        {isTrafficLoading && 'Loading...'}
                        {!isTrafficLoading && uniqueSessionCount !== null && uniqueSessionCount.toLocaleString()}
                        {!isTrafficLoading && uniqueSessionCount === null && '--'}
                      </p>
                    </div>
                  </div>
                  {!isTrafficLoading && trafficUpdatedAt && (
                    <p className="traffic-updated">Last updated: {trafficUpdatedAt}</p>
                  )}
                  <p className="traffic-caption">
                    Raw page loads track every load. Unique sessions increment once per 30-minute timestamp window per browser session.
                  </p>
                </>
              )}
              {showTrafficFallback && (
                <>
                  <div className="traffic-metrics traffic-metrics-fallback">
                    {portfolioSnapshot.map((item) => (
                      <div className="traffic-metric" key={item.label}>
                        <p className="traffic-metric-label">{item.label}</p>
                        <p className="traffic-value traffic-value-neutral">{item.value}</p>
                      </div>
                    ))}
                  </div>
                  <p className="traffic-caption">
                    A quick look at my current portfolio highlights.
                  </p>
                </>
              )}
            </aside>
          </div>
        </section>

      </main>

      <SiteFooter emailNudgeKey={emailNudgeKey} onEmailNudgeEnd={() => setEmailNudgeKey(0)} />
    </div>
  );
}

// Every project, also those without a card on the homepage. It counts no visit.
function ProjectsPage() {
  const { selectedProject, openProjectDetails, closeProjectDetails } = useProjectPopup();

  return (
    <div className="site-wrap">
      <a href="#main-content" className="skip-link">Skip to main content</a>

      <SiteHeader />

      <main id="main-content">
        <section className="container projects">
          <a className="back-link" href="/">Back to homepage</a>
          <h2>All Projects</h2>
          <ProjectList projects={allProjects} onOpen={openProjectDetails} popupOpen={Boolean(selectedProject)} />
        </section>

        {selectedProject && <ProjectPopup project={selectedProject} onClose={closeProjectDetails} />}
      </main>

      <SiteFooter />
    </div>
  );
}

function App({ page }) {
  const clips = useState({ paused: false });

  return (
    <ClipsContext value={clips}>
      {page === 'projects' ? <ProjectsPage /> : <HomePage />}
    </ClipsContext>
  );
}

export default App
