export const profile = {
  firstName: "SUMIP",
  lastName: "CHAUDHARY",
  initial: "S",
  headline: "Electronics, Communications and Information Engineer",
  role: "Junior Software Engineer",
  company: "MandaapX",
  about:
    "I’m an electronics engineer in Kathmandu. During my internship at the Civil Aviation Authority of Nepal, I helped test VHF radios. One of my software projects, YLACE, takes a radio frequency and turns it into an antenna blueprint, a 3D model and a list of parts to cut. I also built Kurten, a clothing store that accepts eSewa payments.",
  location: "Kathmandu, Nepal",
  email: "dev.sumip.dev@gmail.com",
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
      "Kurten holds a guest’s size for 15 minutes at checkout. The server signs each eSewa payment form with HMAC-SHA256 and verifies payment before confirming the order.",
      "When two people try to buy the last item in a size, a conditional database update lets only one reserve it. I tested this with simultaneous orders.",
      "Staff can trace each stock adjustment in the same Next.js app that runs the store. A background job checks unpaid orders.",
      "Lemons, a Gemini assistant, answers questions using the store’s own data. It limits requests per visitor and deletes chats after 30 days.",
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
      "Students can ask questions about their course material and generate summaries with Google PaLM.",
      "A local FAISS index lets the platform search course data offline.",
      "The React interface calls an Express API for sessions, lessons and model requests.",
    ],
    stack: ["React.js", "Node.js", "Google PaLM", "Python", "FAISS", "Hugging Face"],
  },
  {
    title: "Blockchain Product Authentication",
    cover: "/projects/blockchain.webp",
    category: "Supply chain",
    at: "dApp · Bachelor's Final-Year Project",
    points: [
      "Users can check a product’s origin and follow changes in ownership through the supply chain.",
      "Solidity contracts record transfers on Ethereum. The React interface connects to MetaMask, and a Node.js API links those records to product data.",
    ],
    stack: ["React.js", "Node.js", "Solidity", "Web3.js", "Ganache", "MetaMask"],
  },
  {
    title: "KaskoIsP",
    cover: "/projects/kaskoisp.webp",
    category: "ISP comparison",
    at: "ISP Comparison Platform for Nepal",
    points: [
      "Compare internet providers in Nepal on a phone or desktop.",
      "I built a Node.js API that puts records from different providers into a common format so the React interface can compare them side by side.",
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
      "Built React components for production sites and tested their layouts across browsers and screen sizes.",
      "Worked on Vite builds and reviewed changes with the team on GitHub.",
    ],
  },
  {
    title: "Engineering Intern",
    at: "Civil Aviation Authority of Nepal",
    when: "Jan 2025 – Mar 2025",
    where: "Kathmandu, Nepal",
    points: [
      "Helped senior engineers test and maintain VHF radio equipment used in aviation.",
      "Documented system checks and worked with aviation radio protocols.",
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
