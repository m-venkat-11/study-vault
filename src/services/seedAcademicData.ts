import type {
  AcademicYear,
  Resource,
  ResourceType,
  Semester,
  StudyTask,
  Subject,
} from '../types/models';

export function generateSeedData(baseTime: number = Date.now()) {
  const ayId = 'ay_cs_2024';
  const semId = 'sem_3';

  const academicYears: AcademicYear[] = [
    {
      id: ayId,
      name: 'Computer Science (2024-2026)',
      startYear: 2024,
      endYear: 2026,
      isArchived: false,
      displayOrder: 0,
      createdAt: baseTime - 86400000 * 30,
      updatedAt: baseTime - 86400000 * 30,
    },
  ];

  const semesters: Semester[] = [
    {
      id: semId,
      academicYearId: ayId,
      name: 'Sem 3',
      semesterNumber: 3,
      startDate: null,
      endDate: null,
      displayOrder: 0,
      isArchived: false,
      createdAt: baseTime - 86400000 * 28,
      updatedAt: baseTime - 86400000 * 28,
    },
  ];

  const subjects: Subject[] = [
    {
      id: 'sub_java',
      name: 'Java',
      description: 'Object Oriented Programming with Java, JVM Internals & Concurrency',
      icon: 'code',
      color: 'violet',
      semesterId: semId,
      academicYearId: ayId,
      displayOrder: 0,
      isArchived: false,
      createdAt: baseTime - 86400000 * 25,
      updatedAt: baseTime - 86400000 * 25,
    },
    {
      id: 'sub_dbms',
      name: 'DBMS',
      description: 'Relational Database Architecture, SQL, Normalization & Indexing',
      icon: 'database',
      color: 'cyan',
      semesterId: semId,
      academicYearId: ayId,
      displayOrder: 1,
      isArchived: false,
      createdAt: baseTime - 86400000 * 25,
      updatedAt: baseTime - 86400000 * 25,
    },
    {
      id: 'sub_math',
      name: 'Mathematics',
      description: 'Linear Algebra, Probability, Calculus & Graph Theory',
      icon: 'sigma',
      color: 'pink',
      semesterId: semId,
      academicYearId: ayId,
      displayOrder: 2,
      isArchived: false,
      createdAt: baseTime - 86400000 * 25,
      updatedAt: baseTime - 86400000 * 25,
    },
    {
      id: 'sub_dsa',
      name: 'DSA',
      description: 'Data Structures, Dynamic Programming, Trees & Graph Algorithms',
      icon: 'network',
      color: 'amber',
      semesterId: semId,
      academicYearId: ayId,
      displayOrder: 3,
      isArchived: false,
      createdAt: baseTime - 86400000 * 25,
      updatedAt: baseTime - 86400000 * 25,
    },
  ];

  const resources: Resource[] = [];

  function addRes(
    id: string,
    title: string,
    type: ResourceType,
    subjectId: string | null,
    unit: number | null,
    tags: string[],
    extUrl: string | null = null,
    noteText: string | null = null,
    isFav: boolean = false,
  ) {
    resources.push({
      id,
      title,
      description: `Comprehensive study material for ${title}`,
      resourceType: type,
      subjectId,
      semesterId: subjectId ? semId : null,
      academicYearId: subjectId ? ayId : null,
      unitNumber: unit,
      tags,
      isFavorite: isFav,
      displayOrder: resources.length,
      originalFilename: type === 'pdf' ? `${title.replace(/[\s/]+/g, '_')}.pdf` : null,
      mimeType: type === 'pdf' ? 'application/pdf' : type === 'note' ? 'text/markdown' : null,
      fileSize: type === 'pdf' ? 2450000 : null,
      storagePath: null,
      externalUrl: extUrl,
      externalDomain: extUrl ? (extUrl.includes('youtube') ? 'youtube.com' : 'chatgpt.com') : null,
      thumbnailPath: null,
      thumbnailUrl: null,
      noteContent: noteText,
      extractedText: `${title} - key lecture concepts and exam formulas`,
      offlineAvailability: 'local-only',
      pinnedOffline: isFav,
      lastViewedAt: isFav ? baseTime - 3600000 * 4 : null,
      createdAt: baseTime - 86400000 * 10 + resources.length * 3600000,
      updatedAt: baseTime - 86400000 * 10 + resources.length * 3600000,
    });
  }

  // 1. Universal Inbox: Exactly 3 items matching red '3' badge on Inbox in mockup
  addRes('inbox_1', 'AI Prompting Techniques for Exam Prep', 'link', null, null, ['exam', 'ai'], 'https://chatgpt.com/share/study-guide', null);
  addRes('inbox_2', 'Operating Systems Midterm Formula CheatSheet.pdf', 'pdf', null, null, ['cheatsheet', 'exam'], null, null);
  addRes('inbox_3', 'Quick Voice Note - Professor Office Hours Tips', 'note', null, null, ['notes', 'important'], null, 'Focus heavily on Unit 2 concurrency invariants and ACID isolation levels for the midterms.', true);

  // 2. Java: Exactly 24 resources (matching mockup "24 resources")
  const javaTopics = [
    ['Java Memory Model & Heap Architecture', 'pdf', 1, ['lecture', 'important']],
    ['Object-Oriented Design Patterns in Java', 'pdf', 1, ['lecture']],
    ['Java Generics & Type Erasure Deep Dive', 'pdf', 2, ['lecture']],
    ['Collections Framework: HashMap Internals', 'youtube', 2, ['video', 'important'], 'https://www.youtube.com/watch?v=c3RVW3KGIIE'],
    ['Java Concurrency: Threads vs Virtual Threads', 'pdf', 3, ['lecture', 'exam']],
    ['Synchronization & Lock-Free Programming', 'note', 3, ['notes', 'cheatsheet']],
    ['JVM Garbage Collection Algorithms (G1 & ZGC)', 'pdf', 4, ['lecture']],
    ['Stream API and Functional Interfaces', 'youtube', 2, ['video'], 'https://www.youtube.com/watch?v=t1-YZ6bF-g0'],
    ['Java Bytecode & ClassLoader Internals', 'pdf', 4, ['lecture']],
    ['Exception Handling Best Practices in Enterprise Java', 'pdf', 1, ['lecture']],
    ['Reflection & Dynamic Proxies Guide', 'pdf', 2, ['lecture']],
    ['CompletableFuture & Reactive Streams', 'chatgpt', 3, ['ai', 'cheatsheet'], 'https://chatgpt.com/share/java-async'],
    ['JUnit 5 & Mockito Unit Testing Essentials', 'pdf', 1, ['lecture']],
    ['Modern Java Features (Java 17 to 21)', 'note', 2, ['notes', 'cheatsheet']],
    ['Java I/O vs NIO.2 Channels & Buffers', 'pdf', 3, ['lecture']],
    ['Spring Boot Core Annotations CheatSheet', 'pdf', 1, ['cheatsheet', 'exam']],
    ['Effective Java Item 1-30 Summaries', 'note', 2, ['notes']],
    ['Deadlocks, Livelocks & Race Conditions Walkthrough', 'pdf', 3, ['exam', 'important']],
    ['Java Memory Leaks Detection with JConsole', 'pdf', 4, ['lecture']],
    ['Records, Sealed Classes & Pattern Matching', 'pdf', 2, ['lecture']],
    ['Socket Programming & Multi-threaded Server', 'pdf', 3, ['lecture']],
    ['Maven & Gradle Dependency Resolution', 'pdf', 1, ['lecture']],
    ['Java Microbenchmarking with JMH', 'pdf', 4, ['lecture']],
    ['Java Final Semester Question Bank with Solutions', 'pdf', 1, ['exam', 'important']],
  ] as const;

  javaTopics.forEach(([title, type, unit, tags, ext], idx) => {
    addRes(`res_java_${idx + 1}`, title, type as ResourceType, 'sub_java', unit, [...tags], ext ?? null, null, idx < 2);
  });

  // 3. DBMS: Exactly 18 resources (matching mockup "18 resources")
  const dbmsTopics = [
    ['Relational Algebra Operators & Query Trees', 'pdf', 1, ['lecture', 'exam']],
    ['SQL Joins, Subqueries & Window Functions', 'pdf', 1, ['lecture', 'cheatsheet']],
    ['Normalization: 1NF to BCNF Step-by-Step', 'youtube', 2, ['video', 'important'], 'https://www.youtube.com/watch?v=GFQaEYEc8_8'],
    ['Lossless Join & Dependency Preservation Proofs', 'pdf', 2, ['lecture', 'exam']],
    ['B+ Tree Indexing & Search Complexity', 'pdf', 3, ['lecture', 'important']],
    ['Hash Indexing vs Tree Indexing Tradeoffs', 'note', 3, ['notes']],
    ['ACID Properties & Transaction States', 'pdf', 4, ['lecture', 'exam']],
    ['Concurrency Control: 2-Phase Locking (2PL)', 'pdf', 4, ['lecture']],
    ['Deadlock Prevention, Detection & Avoidance', 'pdf', 4, ['lecture']],
    ['Write-Ahead Logging (WAL) & ARIES Recovery', 'pdf', 4, ['lecture']],
    ['Query Optimization & Cost-Based Optimizer', 'pdf', 3, ['lecture']],
    ['Database Storage: Buffer Pool & Page Formats', 'pdf', 3, ['lecture']],
    ['PostgreSQL MVCC Multi-Version Concurrency', 'chatgpt', 4, ['ai', 'notes'], 'https://chatgpt.com/share/postgres-mvcc'],
    ['ER Diagram to Relational Schema Conversion Rules', 'pdf', 1, ['cheatsheet']],
    ['Functional Dependency Armstrong Axioms', 'note', 2, ['notes', 'exam']],
    ['Database Security, Views & Role-Based Access', 'pdf', 1, ['lecture']],
    ['NoSQL Architecture: Document vs Key-Value vs Graph', 'pdf', 3, ['lecture']],
    ['DBMS Previous Year Exam Solutions 2020-2024', 'pdf', 2, ['exam', 'important']],
  ] as const;

  dbmsTopics.forEach(([title, type, unit, tags, ext], idx) => {
    addRes(`res_dbms_${idx + 1}`, title, type as ResourceType, 'sub_dbms', unit, [...tags], ext ?? null, null, idx === 0 || idx === 2);
  });

  // 4. Mathematics: Exactly 32 resources (matching mockup "32 resources")
  for (let i = 1; i <= 32; i++) {
    const unit = ((i - 1) % 4) + 1;
    const isExam = i % 3 === 0;
    const type: ResourceType = i % 5 === 0 ? 'youtube' : i % 4 === 0 ? 'note' : 'pdf';
    addRes(
      `res_math_${i}`,
      i === 1
        ? 'Eigenvalues, Eigenvectors & Diagonalization'
        : i === 2
          ? 'Multivariable Calculus: Gradient & Hessian Matrix'
          : i === 3
            ? 'Discrete Probability Distributions & Expectation'
            : i === 4
              ? 'Graph Theory: Euler & Hamiltonian Paths'
              : `Mathematics Module ${i}: Formulas & Solved Problems`,
      type,
      'sub_math',
      unit,
      isExam ? ['exam', 'important'] : ['lecture', 'notes'],
      type === 'youtube' ? 'https://www.youtube.com/watch?v=PFDu9oVAE-g' : null,
      null,
      i === 1,
    );
  }

  // 5. DSA: Exactly 15 resources (matching mockup "15 resources")
  const dsaTopics = [
    ['Dynamic Programming: 0/1 Knapsack & Subset Sum', 'pdf', 1, ['lecture', 'important']],
    ['Longest Common Subsequence & Edit Distance', 'pdf', 1, ['lecture']],
    ['Binary Search Variations & Predicate Functions', 'youtube', 1, ['video'], 'https://www.youtube.com/watch?v=GU7DpgHINWQ'],
    ['Segment Tree & Fenwick (Binary Indexed) Tree', 'pdf', 2, ['lecture', 'exam']],
    ['Trie Data Structure & Autocomplete Implementation', 'note', 2, ['notes']],
    ['Dijkstra and Bellman-Ford Shortest Path Algorithms', 'pdf', 3, ['lecture', 'important']],
    ['Kruskal and Prim Minimum Spanning Tree', 'pdf', 3, ['lecture']],
    ['Topological Sort & Kahn Algorithm', 'pdf', 3, ['lecture']],
    ['Disjoint Set Union (DSU) with Path Compression', 'pdf', 2, ['cheatsheet']],
    ['Graph Bipartiteness Check using BFS & DFS', 'pdf', 3, ['lecture']],
    ['Heap Sort & Priority Queue in O(log n)', 'pdf', 2, ['lecture']],
    ['Matrix Chain Multiplication with Memoization', 'chatgpt', 1, ['ai', 'exam'], 'https://chatgpt.com/share/dp-mcm'],
    ['Backtracking: N-Queens & Sudoku Solver', 'pdf', 4, ['lecture']],
    ['Asymptotic Notation & Master Theorem CheatSheet', 'pdf', 4, ['cheatsheet', 'exam']],
    ['DSA Comprehensive Interview & Exam Problem Bank', 'pdf', 1, ['exam', 'important']],
  ] as const;

  dsaTopics.forEach(([title, type, unit, tags, ext], idx) => {
    addRes(`res_dsa_${idx + 1}`, title, type as ResourceType, 'sub_dsa', unit, [...tags], ext ?? null, null, idx === 0 || idx === 5);
  });

  const tasks: StudyTask[] = [
    {
      id: 'task_1',
      title: 'Review B+ Tree indexing & node split calculations',
      subjectId: 'sub_dbms',
      semesterId: semId,
      dueDate: new Date(baseTime + 86400000 * 2).toISOString().slice(0, 10),
      completed: false,
      createdAt: baseTime - 86400000,
      updatedAt: baseTime - 86400000,
    },
    {
      id: 'task_2',
      title: 'Practice Java 21 Virtual Threads & Structured Concurrency',
      subjectId: 'sub_java',
      semesterId: semId,
      dueDate: new Date(baseTime + 86400000 * 4).toISOString().slice(0, 10),
      completed: true,
      createdAt: baseTime - 86400000 * 2,
      updatedAt: baseTime - 86400000,
    },
    {
      id: 'task_3',
      title: 'Solve Graph Dijkstra and Bellman-Ford practice questions',
      subjectId: 'sub_dsa',
      semesterId: semId,
      dueDate: new Date(baseTime + 86400000 * 5).toISOString().slice(0, 10),
      completed: false,
      createdAt: baseTime - 86400000,
      updatedAt: baseTime - 86400000,
    },
    {
      id: 'task_4',
      title: 'Revise Eigenvalues & Diagonalization formulas',
      subjectId: 'sub_math',
      semesterId: semId,
      dueDate: null,
      completed: true,
      createdAt: baseTime - 86400000 * 3,
      updatedAt: baseTime - 86400000,
    },
  ];

  return { academicYears, semesters, subjects, resources, tasks };
}
