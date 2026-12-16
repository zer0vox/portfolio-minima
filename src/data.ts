export const profile = {
  firstName: "SUMIP",
  lastName: "CHAUDHARY",
  initial: "S",
  headline: "Electronics, Communications and Information Engineer",
  role: "Junior Software Engineer",
  company: "MandaapX",
  about:
    "I build production-grade web applications end to end, from intuitive interfaces to solid back-end APIs. I have a B.E. in Electronics, Communication & Information Engineering, and my recent work includes an e-commerce store with eSewa payments and a browser-based antenna design studio. My bachelor's final-year projects were an AI-powered e-learning platform and a blockchain-based product authentication system. I care about clean code, performance and user-centric design.",
  location: "Kathmandu, Nepal",
  email: "sumip780@gmail.com",
  github: "https://github.com/zer0vox",
  githubLabel: "github.com/zer0vox",
  linkedin: "https://www.linkedin.com/in/sumip-chaudhary/",
  linkedinLabel: "linkedin.com/in/sumip-chaudhary",
  // Built from this file by `npm run cv` (scripts/build-cv.ts).
  cv: "/Sumip_Chaudhary_CV.pdf",
  cvFileName: "Sumip_Chaudhary_CV.pdf",
};

export type Project = {
  title: string;
  cover: string;
  category: string;
  at?: string;
  points: string[];
  stack: string[];
  link?: { href: string; label: string };
};

export const projects: Project[] = [
  {
    title: "Kurten",
    cover: "/projects/kurten.webp",
    category: "E-commerce",
    at: "E-commerce for Limited Clothing Drops",
    points: [
      "Storefront and staff admin for a clothing brand's seasonal drops, built as one Next.js 16 App Router app with Payload CMS 3 on PostgreSQL.",
      "Guest checkout through eSewa ePay v2: HMAC-SHA256 signed payment forms, server-side payment verification, 15-minute stock holds and a background job that reconciles unpaid orders.",
      "Oversell-proof stock per size using atomic conditional updates, checked by a concurrency race script, plus an admin stock page with a full adjustment history.",
      "Lemons, a Gemini-powered shop assistant that answers only from the store's own data, with per-visitor rate limits and 30-day chat retention.",
    ],
    stack: ["Next.js", "React", "TypeScript", "Payload CMS", "PostgreSQL", "Tailwind CSS", "GSAP", "Gemini API", "Playwright"],
    link: { href: "https://github.com/zer0vox/kurten", label: "View on GitHub" },
  },
  /* Temporarily hidden from the portfolio.
  {
    title: "Cache Stampede Protection API",
    at: "Flash-Sale Backend",
    points: [
      "Flash-sale API that shows how one expired cache key turns 500 concurrent requests into 500 database queries, and compares four ways to handle the miss.",
      "Built request coalescing (singleflight), a Redis distributed lock with Lua compare-and-delete release and lock renewal, TTL jitter and XFetch probabilistic early refresh.",
      "Measured with a custom load harness across two server processes: database queries cut from 500 to 1 and p99 latency from 1.9 s to 1.1 s. Covered by 31 pytest concurrency tests and chaos scripts for lock, Redis and database failures.",
    ],
    stack: ["Python", "FastAPI", "Redis", "SQLAlchemy (async)", "PostgreSQL", "pytest"],
    link: { href: "https://github.com/zer0vox/rese", label: "View on GitHub" },
  },
  */
  {
    title: "YLACE",
    cover: "/projects/ylace.webp",
    category: "Antenna design",
    at: "RF Lab Antenna Design Studio",
    points: [
      "Browser-based antenna designer that sizes Yagi-Uda, rhombic, vee, log-periodic and parabolic dish antennas for a target frequency.",
      "Renders a live 3D model in Three.js, an SVG blueprint and a cut list, all computed client-side from Balanis-based design equations.",
      "Code-split so Three.js loads only with the 3D view, keeping the first load small.",
    ],
    stack: ["React", "TypeScript", "Three.js", "Tailwind CSS", "Vite"],
    link: { href: "https://github.com/zer0vox/YLACE", label: "View on GitHub" },
  },
  {
    title: "E-Sikshya",
    cover: "/projects/e-sikshya.webp",
    category: "AI-assisted learning",
    at: "Intelligent E-Learning Platform · Bachelor's Final-Year Project",
    points: [
      "Full-stack, AI-powered learning platform with intelligent Q&A and automatic text summarization using Google PaLM.",
      "Offline-capable retrieval-augmented system using FAISS vector search over CSV-based datasets.",
      "Accessible React.js front end, backed by RESTful Node.js/Express.js services for sessions, content delivery and AI requests.",
    ],
    stack: ["React.js", "Node.js", "Google PaLM", "Python", "FAISS", "Hugging Face"],
  },
  {
    title: "Blockchain Product Authentication",
    cover: "/projects/blockchain.webp",
    category: "Supply chain",
    at: "dApp · Bachelor's Final-Year Project",
    points: [
      "Decentralized application that verifies FMCG product authenticity to combat counterfeiting.",
      "Ethereum smart contracts in Solidity for product lifecycle tracking and ownership management.",
      "React.js front end with Web3.js / MetaMask, plus a Node.js backend that bridges on-chain and off-chain data over REST.",
    ],
    stack: ["React.js", "Node.js", "Solidity", "Web3.js", "Ganache", "MetaMask"],
  },
  {
    title: "KaskoIsP",
    cover: "/projects/kaskoisp.webp",
    category: "ISP comparison",
    at: "ISP Comparison Platform for Nepal",
    points: [
      "Production-ready web app for comparing Internet Service Providers across Nepal.",
      "Fast, responsive React.js front end with a strong focus on UX and accessibility.",
      "REST API backend that aggregates, normalizes and serves ISP data with efficient queries.",
    ],
    stack: ["React.js", "Node.js", "REST API"],
    link: { href: "https://github.com/zer0vox/KaskoIsP", label: "View on GitHub" },
  },
  {
    title: "Coffee Vending Machine",
    cover: "/projects/coffee.webp",
    category: "Digital logic",
    at: "FSM Simulation",
    points: [
      "Designed and simulated a finite state machine for vending logic that handles multiple cash denominations, change return and dispensing.",
    ],
    stack: ["Verilog", "Xilinx ISE", "FSM Design"],
  },
];

export type Experience = {
  title: string;
  at: string;
  when: string;
  where?: string;
  points?: string[];
};

export const experience: Experience[] = [
  {
    title: profile.role,
    at: profile.company,
    when: "Present",
  },
  {
    title: "Frontend Design Intern",
    at: "NepBud InfoTech Pvt. Ltd.",
    when: "Nov 2025 – Jan 2026",
    where: "Jwagal, Lalitpur, Nepal",
    points: [
      "Built modular, reusable React components and shipped them into production projects with React.js, Vite, JavaScript and HTML/CSS.",
      "Implemented responsive UI/UX with cross-browser compatibility and a consistent experience across devices.",
      "Optimized performance using Vite's build tooling; collaborated through Git/GitHub code reviews.",
    ],
  },
  {
    title: "Engineering Intern",
    at: "Civil Aviation Authority of Nepal",
    when: "Jan 2025 – Mar 2025",
    where: "Kathmandu, Nepal",
    points: [
      "Assisted with maintenance and operational oversight of wireless communication systems in live aviation environments.",
      "Worked with VHF communication systems and aviation communication protocols.",
      "Supported senior engineers with system checks, equipment testing and technical documentation.",
    ],
  },
];

export const skills: { label: string; value: string }[] = [
  { label: "Frontend", value: "React.js, Next.js, TypeScript, JavaScript (ES6+), HTML5, CSS3, Tailwind CSS, Three.js, Figma, Adobe Photoshop / Illustrator" },
  { label: "Backend", value: "Node.js, Express.js, Python, FastAPI, Payload CMS, REST API development" },
  { label: "Databases", value: "PostgreSQL, MongoDB, MySQL, Redis" },
  { label: "Blockchain", value: "Solidity, Web3.js, Ethereum, Ganache, MetaMask" },
  { label: "AI / ML", value: "Google PaLM, Gemini API, Hugging Face, FAISS, chatbot development" },
  { label: "Languages", value: "C++, C, MATLAB, VHDL" },
  { label: "Tools", value: "Git, GitHub, VS Code, Postman, pytest, Playwright, Proteus, Xilinx ISE" },
  { label: "Strengths", value: "Problem solving, team collaboration, UI/UX sense, technical documentation, system simulation, agile workflow" },
];

export const writing = [
  {
    title: "Blockchain-Driven Supply Chain Innovation for the FMCG Sector",
    when: "Dec 2025",
    sub: "Sumip Chaudhary, Ramesh Tamang, Ashok G.M. · Journal of Himalaya College of Engineering, Tribhuvan University",
    link: { href: "https://doi.org/10.3126/jhcoe.v2i1.91516", label: "doi.org/10.3126/jhcoe.v2i1.91516" },
  },
];

export const education = [
  {
    title: "B.E. Electronics, Communication & Information Engineering",
    when: "2021 – 2025",
    sub: "Himalaya College of Engineering, Tribhuvan University · Lalitpur, Nepal",
  },
  {
    title: "Registered Electronics Engineer",
    when: "2025",
    sub: "Nepal Engineering Council (10th General Registration) · Kathmandu",
  },
  {
    title: "+2 Science",
    when: "2020",
    sub: "Kathmandu Model Secondary School · Kathmandu",
  },
];

export const menuItems = [
  { label: "Projects", href: "#projects" },
  { label: "About", href: "#about" },
  { label: "Experience", href: "#experience" },
  { label: "Skills", href: "#skills" },
  { label: "Writing", href: "#writing" },
  { label: "Education", href: "#education" },
  { label: "Contact", href: "#contact" },
];

export const socials = [
  { label: "GitHub", href: profile.github },
  { label: "LinkedIn", href: profile.linkedin },
  { label: "Instagram", href: "https://www.instagram.com/mipxyz____/" },
  { label: "Facebook", href: "https://www.facebook.com/sumip2279k" },
  { label: "ghb studio", href: "https://greenhueblues.me" },
];
