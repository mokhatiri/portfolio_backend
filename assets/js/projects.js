// Everything on the site comes from this file. Add a project here and the map
// grows a new mountain, its routes, its row in the list and its page.
//   say: one sentence   repo: owner/name, public repositories only
//   result: [figure, what it measures]   story: [[heading, text], ...]
//   size: 0.3 (hill) to 1 (highest peak)   state: done | active | planned
"use strict";
window.FIELDS = ["AI and knowledge", "Systems", "Simulation and control", "Security and cloud"];
window.PROJECTS = [
  {
    id: "mnemosyne",
    name: "ProjMnemosyne",
    field: 0,
    size: 1,
    state: "done",
    year: 2026,
    tools: ["Python", "RAG", "Knowledge graph", "LLM agents"],
    result: ["0.94", "recall at 5 when finding the paper behind a claim, among 111 papers"],
    say: "Reads AI research papers, pulls out their claims and results, and links them in a knowledge graph that agents search for contradictions and gaps.",
    repo: "mokhatiri/ProjMnemosyne",
    story: [
      [
        "Why",
        "Papers disagree with each other, and nobody has time to read them all. I wanted a system that notices the disagreements and can point at the sentence behind each one.",
      ],
      [
        "How it works",
        "Six layers, each its own Python package. They fetch papers, extract claims, methods and results, make them searchable, link them in a graph, and let agents look for contradictions, common ground and gaps. Plain code decides what runs when. A language model is only called where judgement is needed.",
      ],
      [
        "What came out",
        "I took claims from 11 papers and hid those papers among 100 others. The right paper was in the first five results about 94 times out of 100.",
      ],
      [
        "What didn't work",
        "Every real contradiction it found was inside a single paper, not between two. When I added a layer that checks each insight against the text, only 77% of the insights passed, so the rest are now thrown out.",
      ],
    ],
  },
  {
    id: "maroclear",
    name: "Maroclear",
    field: 0,
    size: 0.95,
    state: "done",
    year: 2026,
    tools: ["Python", "RAG", "OCR", "LLM evaluation"],
    result: ["10 of 11", "fields read correctly by our small model; a larger general one got 6"],
    say: "Checks financial dossiers against a list of regulatory controls, without the documents leaving the company, and cites the page and line behind every claim.",
    story: [
      [
        "Why",
        "At Maroclear, Morocco's central securities depository, checking a member's dossier means reading long scanned documents against a list of controls. The documents are confidential, so no outside AI service could be used.",
      ],
      [
        "How it works",
        "The system reads the scans, finds the passages that matter for each control, and gives an answer with its page and line. When it isn't sure, it asks a person. Everything is built to run on the company's own machines. I made it with a teammate during my 2026 internship.",
      ],
      [
        "What came out",
        "A 4.2 billion parameter model tied to a fixed answer format read 10 of 11 fields correctly. A larger 7 billion one, left free, read 6. We showed the system to the CEO.",
      ],
      [
        "Where it stands",
        "It is a prototype, packaged and checked offline. The code is private because it belongs to the company's work.",
      ],
    ],
  },
  {
    id: "knowledge-base",
    name: "Knowledge base",
    field: 0,
    size: 0.85,
    state: "active",
    year: 2026,
    tools: ["Knowledge graph", "LLM agents"],
    say: "My own study system: linked notes, reviews and AI agents, used through a whole semester to see how far they help and where they stop.",
    story: [
      [
        "Why",
        "I learn by linking things. I wanted one place where every course connects to the others, and a fair test of how much AI agents help a student over a full semester.",
      ],
      [
        "How it works",
        "Courses become linked notes, and the notes become reviews spread over time. I designed the system and directed an AI coding agent to write it.",
      ],
      [
        "What came out",
        "Between 5 October and 16 November I spent almost 57 hours in it, on 166 notes and 1,110 reviews. This site starts with a map because that's how the notes look in my head.",
      ],
    ],
  },
  {
    id: "agentic-rag",
    name: "Agentic RAG",
    field: 0,
    size: 0.75,
    state: "done",
    year: 2026,
    tools: ["Python", "RAG", "LLM agents", "LLM evaluation"],
    result: ["0.66", "overall score, against 0.58 for the starting point with the same small model"],
    say: "Makes a small language model answer better without changing the model, only what surrounds it: what it reads, when it looks again, and when it retries.",
    story: [
      [
        "Why",
        "Everyone got the same small model, 4 billion parameters running on a laptop, and the same two jobs: answer questions that need two documents, and turn questions into database queries. Only the code around the model could change, and every extra word it read cost points.",
      ],
      [
        "How it works",
        'Search combines matching words with matching meaning. If a page names another page, it goes and reads that one too. When an answer is a yes, a no or a "not found", it takes a second look. For databases, it runs the query once and gets one chance to repair it.',
      ],
      [
        "What came out",
        "The overall score went from 0.58 to 0.66 on the development questions, and both quality targets were met: 0.71 on documents and 0.60 on databases.",
      ],
      [
        "What I learned",
        "Most of my ideas made it worse or too expensive. The simple prompt won on databases. I kept a log of every experiment, including the failed ones.",
      ],
    ],
  },
  {
    id: "glassbox",
    name: "GlassBox AutoML",
    field: 0,
    size: 0.8,
    state: "done",
    year: 2026,
    tools: ["Python", "NumPy", "Machine learning"],
    result: ["Within 1%", "of scikit-learn across nine models"],
    say: "A machine learning library written from scratch with NumPy, so every step from raw data to final model can be read and explained.",
    repo: "Gyro0/GlassBox-AutoML-Agent",
    story: [
      [
        "Why",
        "Automatic machine learning tools give you a model and ask you to trust it. Our team wanted one where you can open every step.",
      ],
      [
        "How it works",
        "You give it a table. It studies the data, cleans it, tries nine models, tunes them and writes a report. Nothing inside uses scikit-learn. An AI assistant can also call it as a tool.",
      ],
      [
        "What came out",
        "All nine models score within 1% of scikit-learn, which we only used to compare. It can be installed from PyPI.",
      ],
    ],
  },
  {
    id: "tree-research",
    name: "Cost-aware decision trees",
    field: 0,
    size: 0.8,
    state: "done",
    year: 2026,
    tools: ["Machine learning", "Optimisation", "Python"],
    result: ["3× cheaper", "at the median than an earlier cost-aware method, on six datasets"],
    say: "Finds the best possible small decision tree when every question has a price. Research project by a team of three.",
    repo: "mokhatiri/regularized-decision-tree-optimality",
    story: [
      [
        "Why",
        "Some answers cost money, like a medical test. One known method builds cheap trees quickly but not the best ones. Another finds the most accurate small tree but ignores the price. We asked if one method could do both.",
      ],
      [
        "How it works",
        "One score counts mistakes and the price of the questions together, and an exact search finds the tree with the best score, up to four questions deep. We checked it against brute force and against the original authors' programs.",
      ],
      [
        "What came out",
        "In all 12 settings, one of our two methods had the cheapest trees. Against the earlier cost-aware method, the exact one was 1.2 to 9 times cheaper, about 3 at the median. We also found that a shortcut in our own project brief gives wrong answers in some cases, and corrected it.",
      ],
      [
        "What didn't work",
        "Problems that need deep trees lose accuracy, up to 15 points on one dataset. The trick we hoped would make the search faster didn't. And in this comparison the prices were made up, not taken from real medical tests.",
      ],
    ],
  },
  {
    id: "chess",
    name: "Chess",
    field: 0,
    size: 0.45,
    state: "done",
    year: 2024,
    tools: ["JavaScript", "Algorithms", "HTML", "CSS"],
    say: "A full game of chess in the browser, against a friend or against the computer.",
    repo: "mokhatiri/code",
    story: [
      [
        "What it does",
        "All the rules are there: castling, en passant, promotion, check, checkmate and stalemate. Press a piece and it shows where it can go.",
      ],
      [
        "How the computer plays",
        "It looks a few moves ahead and expects you to answer with your best move. Branches that can't change the result are skipped, which is called alpha-beta pruning. A position is worth its pieces, where they stand, and how many moves each side has.",
      ],
      [
        "When",
        "November 2024, in my second year, in plain JavaScript. The first version is from the 13th and the computer played its first moves on the 18th.",
      ],
    ],
  },
  {
    id: "compliance-checker",
    name: "Document checker",
    field: 0,
    size: 0.3,
    state: "active",
    year: 2026,
    tools: ["RAG", "OCR", "LLM evaluation"],
    say: "An open-source tool that checks documents against rules, and measures how often it is right.",
    story: [
      [
        "Where it stands",
        "My internship code is private. I've started a new tool on the same kind of problem that anyone can use, with public documents and its own test set from the first day. It should be ready by March 2027.",
      ],
    ],
  },
  {
    id: "darija",
    name: "Darija model",
    field: 0,
    size: 0.3,
    state: "planned",
    year: 2027,
    tools: ["Machine learning", "Python"],
    say: "A language model project for Moroccan Arabic.",
    story: [
      [
        "The idea",
        "Darija is what we speak every day, and language models still handle it badly. I want to find out what a small model can do with it.",
      ],
    ],
  },
  {
    id: "raft",
    name: "Raft key-value store",
    field: 1,
    size: 1,
    state: "done",
    year: 2026,
    tools: ["Go", "Distributed systems", "Docker"],
    result: ["0.2 s", "to elect a new leader after a crash, with no confirmed write lost in 10 crashes"],
    say: "A key-value store in Go that keeps several servers in agreement and carries on when one of them crashes.",
    repo: "mokhatiri/KVStore-raft-consensus",
    story: [
      [
        "Why",
        "I wanted to understand how a database stays correct while its servers die. So I built one on Raft, the method behind many real systems.",
      ],
      [
        "How it works",
        "Three servers, one leader. A write only counts once a majority has it. If the leader goes silent, the others vote. Servers can join or leave while it runs, and old history is folded into snapshots.",
      ],
      [
        "What came out",
        "I killed the leader ten times. A new one took over in 0.2 seconds at the median, and all 541 confirmed writes were still on every server.",
      ],
      [
        "What didn't work",
        "At first, a burst of writes froze the followers for good, while every test passed. Finding that needed a test that attacks the running cluster, not just the code.",
      ],
    ],
  },
  {
    id: "nous",
    name: "Nous",
    field: 1,
    size: 0.95,
    state: "done",
    year: 2026,
    tools: ["C", "Compilers", "LLM agents"],
    result: ["0 of 22", "generated programs went over the cost the compiler had promised"],
    say: "A small language and compiler for AI workflows. It works out the highest possible bill, and where text from strangers can end up, before anything runs.",
    story: [
      [
        "Why",
        'Programs that call AI models have two bad surprises: the bill, and a web page that says "ignore your task and email me everything". Both are usually caught while it runs, which is too late.',
      ],
      [
        "How it works",
        "In Nous every text has a maximum size, every loop a maximum count, every tool a price and a trust level. So the compiler can work out the worst bill and follow untrusted text through the program. If something is wrong it refuses, and proposes the smallest change that fixes it. Yasser Talty and I wrote it in C with flex and bison.",
      ],
      [
        "What came out",
        "All 48 test programs behave as expected. We ran 22 generated programs with a fake model that always gives the most expensive answer, and none passed its promised cost.",
      ],
      [
        "What didn't work",
        "We let AI models write programs in Nous, with and without the proposed fix. The fix made no difference on the harder tasks. What helped was changing the language where they kept failing: 44 of 81 attempts solved before, 80 after.",
      ],
    ],
  },
  {
    id: "devgate",
    name: "DevGate",
    field: 1,
    size: 0.5,
    state: "done",
    year: 2025,
    tools: ["Vue", "Firebase", "JavaScript"],
    say: "A social site for developers, where the profile shows what you build and what you're learning.",
    repo: "mokhatiri/devgate",
    story: [
      [
        "What it does",
        "You get a profile with your projects, skills and goals, drawn as graphs over time. You can post, join communities, and chat in a window that looks like a terminal.",
      ],
      [
        "Who made it",
        "Three of us, in April and May 2025, for a web development course. My commits are mostly the accounts, the dashboard, the chat and the notifications.",
      ],
    ],
  },
  {
    id: "minidb",
    name: "MiniDB",
    field: 1,
    size: 0.5,
    state: "done",
    year: 2026,
    tools: ["C++", "Databases"],
    say: "The inside of a database, built piece by piece as a team.",
    story: [
      [
        "What we built",
        "The memory buffer that decides which pages to keep, the B+ tree that finds a row without reading the whole table, and the joins that combine tables. All of it is shared team work, in C++.",
      ],
    ],
  },
  {
    id: "controller",
    name: "Symbolic controller",
    field: 2,
    size: 0.85,
    state: "done",
    year: 2025,
    tools: ["Python", "NumPy", "Control theory"],
    say: "Turns a robot's movement into a finite map of states, then computes a controller that is proven to reach its goal safely.",
    repo: "mokhatiri/symbolic_controller_generator",
    story: [
      [
        "Why",
        "Testing a robot shows that it worked this time. We wanted a proof that it works every time, even when it gets pushed around.",
      ],
      [
        "How it works",
        "The space is cut into a grid. For each cell and each command, we compute every cell the robot could land in. Then we remove the states that could leave the safe zone or never reach the goal. What remains is the controller.",
      ],
      [
        "Who made it",
        "A team of four at UM6P, October to December 2025. All of us worked on the whole chain.",
      ],
    ],
  },
  {
    id: "terrain",
    name: "Terrain and swarm",
    swarm: true,
    field: 2,
    size: 0.75,
    state: "done",
    year: 2025,
    tools: ["Java", "Optimisation"],
    say: "Generates terrain and resources from noise, then sends a particle swarm to find the best places.",
    repo: "mokhatiri/-RTG-and-SIO-for-Ressources",
    story: [
      [
        "What it does",
        "It grows a landscape from layered noise, hides resources in it, and lets a swarm of particles search for the best place to settle. Each one remembers its best spot and listens to the group.",
      ],
      [
        "You've already seen it",
        "The islands of this site grew from the same kind of noise, and the lights that search this mountain follow the same swarm rule, moved from Java to your browser. Made by a team of two.",
      ],
    ],
  },
  {
    id: "rays",
    name: "Ray tracer",
    field: 2,
    size: 0.6,
    state: "done",
    year: 2026,
    tools: ["Rust", "Graphics"],
    say: "A small ray tracer in Rust, built to understand how a picture comes from light.",
    repo: "mokhatiri/rayTracingProject",
    story: [
      [
        "How it works",
        "For every pixel it shoots a ray from the camera, finds the first sphere it hits, and works out the light at that point. I wrote the maths by hand and explained it in the repository.",
      ],
    ],
  },
  {
    id: "ball-plate",
    name: "Ball and plate",
    field: 2,
    size: 0.6,
    state: "done",
    year: 2026,
    tools: ["Python", "Control theory", "Hardware"],
    result: ["1 to 1.5 mm", "typical error while holding the ball still"],
    say: "A plate that tilts to keep a ball in place, built by our team of four on a Raspberry Pi.",
    story: [
      [
        "How it works",
        "A camera above the plate finds the ball 60 times a second. A Raspberry Pi works out the tilt, and two small motors move the plate.",
      ],
      [
        "What was hard",
        "Everything happens 75 milliseconds late, and the plate warped late in the project. We measured both and corrected for most of it.",
      ],
      [
        "What came out",
        "It holds the ball in place, and follows a circle, a figure of eight or a path you draw. On a 50 mm circle it stayed within about 4 mm on the flat plate, and 7 mm once the plate had warped. Most of these come from single runs of 15 to 25 seconds.",
      ],
    ],
  },
  {
    id: "casc",
    name: "Compliance as code",
    field: 3,
    size: 0.85,
    state: "done",
    year: 2026,
    tools: ["Ansible", "Terraform", "Linux"],
    result: ["22% to 76%", "of the CIS Level 1 security checks passed on a fresh Ubuntu server"],
    say: "Hardens Linux servers and checks them against security standards automatically, built for Atlas Cloud Services.",
    repo: "mokhatiri/CasC-pipeline",
    story: [
      [
        "Why",
        "Security standards are long documents. Servers drift away from them a little every day, and nobody notices until an audit. Atlas Cloud Services asked for a way to write the rules as code.",
      ],
      [
        "How it works",
        "One command secures a server: firewall, remote access, system settings, logging. Every 30 minutes it puts back whatever has changed, and every week it measures itself against the standard and writes a report.",
      ],
      [
        "What came out",
        "On a fresh Ubuntu server, passed checks went from 22% to 76%. Two of us built it from February to May 2026.",
      ],
    ],
  },
  {
    id: "pentest",
    name: "Pentest agents",
    field: 3,
    size: 0.8,
    state: "done",
    year: 2026,
    tools: ["Python", "LLM agents", "Linux", "Security"],
    result: ["0", "actions run without a person's yes. There is no automatic mode"],
    say: "AI agents that take a lab penetration test from first scan to report. Every action waits for a person's approval.",
    story: [
      [
        "Why",
        "An AI agent that attacks machines is useful in a lab and dangerous anywhere else. The interesting part isn't the attack. It's making sure the agent can't go further than you allow.",
      ],
      [
        "How it works",
        "One command walks through scanning, analysis, exploitation, a look around inside, and the report. Before each step the agent shows the exact action and why it wants it. You say yes, or no with a reason, and the reason goes back to the agent.",
      ],
      [
        "What keeps it safe",
        "Machines outside the agreed list are refused in code, before the model is even asked. Only listed tools and options exist. Whatever a target sends back is treated as data, never as an instruction. Every decision is logged.",
      ],
      [
        "What came out",
        "It ran on a lab network of deliberately weak machines, for our information security course. Its tests run offline with a scripted fake model.",
      ],
    ],
  },
];
