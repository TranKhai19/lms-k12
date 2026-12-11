import { db, uid } from './db'
import { getAcademicConfig } from './academic'
import type { Exam } from './types'

/** Tạo tài khoản, đề mẫu, lịch sử học tập nhiều năm học, lớp công khai & lộ trình. */
export function seed() {
  const now = Date.now()
  const { currentSchoolYear: Y } = getAcademicConfig() // VD: 2026 => năm học 2026–2027

  if (localStorage.getItem('sgkbot:seeded')) {
    const users = db.users.all()
    if (!users.some((u) => u.email === 'admin@demo.vn')) {
      db.users.insert({ id: uid(), name: 'Quản trị viên (Admin)', email: 'admin@demo.vn', password: '123456', role: 'admin', grade: 0, bookSeries: 'Kết nối tri thức với cuộc sống', createdAt: now })
    }
    if (!users.some((u) => u.email === 'tudo@demo.vn')) {
      db.users.insert({
        id: uid(),
        name: 'Hoàng Nam (Tự do)',
        email: 'tudo@demo.vn',
        password: '123456',
        role: 'learner',
        grade: 0,
        bookSeries: 'Kết nối tri thức với cuộc sống',
        learningGoal: 'Ôn thi Tốt nghiệp THPT / Đại học',
        createdAt: now,
      })
    }
    if (!users.some((u) => u.email === 'gvvan@demo.vn')) {
      db.users.insert({
        id: uid(),
        name: 'Thầy Minh (GV Ngữ văn)',
        email: 'gvvan@demo.vn',
        password: '123456',
        role: 'teacher',
        grade: 9,
        bookSeries: 'Kết nối tri thức với cuộc sống',
        teachingBranch: 'xa-hoi',
        createdAt: now,
      })
    }
    // Bổ sung thông tin năm học, lịch sử & khối chuyên môn giáo viên cho tài khoản cũ
    for (const u of users) {
      if (u.role === 'teacher' && !u.teachingBranch) {
        db.users.update(u.id, { teachingBranch: u.email === 'gvvan@demo.vn' ? 'xa-hoi' : 'tu-nhien' })
      }
      if (u.role === 'student' && (u.academicYear === undefined || u.officialGrade === undefined)) {
        const g = u.officialGrade ?? (u.grade || 9)
        const history =
          u.gradeHistory ??
          [
            ...(g > 1 ? [{ schoolYear: Y - 1, grade: g - 1, status: 'promoted' as const, updatedAt: now - 365 * 864e5 }] : []),
            { schoolYear: Y, grade: g, status: 'active' as const, updatedAt: now },
          ]
        db.users.update(u.id, { officialGrade: g, academicYear: Y, gradeHistory: history })
      }
    }
    return
  }
  localStorage.setItem('sgkbot:seeded', '1')

  db.users.insert({ id: uid(), name: 'Quản trị viên (Admin)', email: 'admin@demo.vn', password: '123456', role: 'admin', grade: 0, bookSeries: 'Kết nối tri thức với cuộc sống', createdAt: now - 10 * 864e5 })
  const teacher = db.users.insert({ id: uid(), name: 'Cô Lan (GV Toán)', email: 'gv@demo.vn', password: '123456', role: 'teacher', grade: 9, bookSeries: 'Kết nối tri thức với cuộc sống', teachingBranch: 'tu-nhien', createdAt: now - 9 * 864e5 })
  db.users.insert({ id: uid(), name: 'Thầy Minh (GV Ngữ văn)', email: 'gvvan@demo.vn', password: '123456', role: 'teacher', grade: 9, bookSeries: 'Kết nối tri thức với cuộc sống', teachingBranch: 'xa-hoi', createdAt: now - 8 * 864e5 })
  const learner = db.users.insert({
    id: uid(),
    name: 'Hoàng Nam (Tự do)',
    email: 'tudo@demo.vn',
    password: '123456',
    role: 'learner',
    grade: 0,
    bookSeries: 'Kết nối tri thức với cuộc sống',
    learningGoal: 'Ôn thi Tốt nghiệp THPT / Đại học',
    createdAt: now - 6 * 864e5,
  })

  const students = [
    {
      name: 'Minh An (lớp 3)',
      email: 'hs3@demo.vn',
      grade: 3,
      ago: 8,
      gradeHistory: [
        { schoolYear: Y - 1, grade: 2, status: 'promoted' as const, updatedAt: now - 365 * 864e5 },
        { schoolYear: Y, grade: 3, status: 'active' as const, updatedAt: now - 90 * 864e5 },
      ],
    },
    {
      name: 'Bảo Ngọc (lớp 9)',
      email: 'hs9@demo.vn',
      grade: 9,
      ago: 7,
      gradeHistory: [
        { schoolYear: Y - 2, grade: 7, status: 'promoted' as const, updatedAt: now - 730 * 864e5 },
        { schoolYear: Y - 1, grade: 8, status: 'promoted' as const, updatedAt: now - 365 * 864e5 },
        { schoolYear: Y, grade: 9, status: 'active' as const, updatedAt: now - 90 * 864e5 },
      ],
    },
    {
      name: 'Quốc Huy (lớp 12)',
      email: 'hs12@demo.vn',
      grade: 12,
      ago: 5,
      gradeHistory: [
        { schoolYear: Y - 1, grade: 11, status: 'promoted' as const, updatedAt: now - 365 * 864e5 },
        { schoolYear: Y, grade: 12, status: 'active' as const, updatedAt: now - 90 * 864e5 },
      ],
    },
  ].map((s) =>
    db.users.insert({
      id: uid(),
      name: s.name,
      email: s.email,
      password: '123456',
      role: 'student',
      grade: s.grade,
      officialGrade: s.grade,
      academicYear: Y,
      gradeHistory: s.gradeHistory,
      bookSeries: 'Kết nối tri thức với cuộc sống',
      createdAt: now - s.ago * 864e5,
    }),
  )

  const examMath9: Exam = {
    id: uid(),
    ownerId: teacher.id,
    title: 'Kiểm tra 15 phút – Căn bậc hai',
    grade: 9,
    subjectId: 'toan',
    durationMin: 15,
    source: 'manual',
    isSample: true,
    createdAt: now - 5 * 864e5,
    updatedAt: now - 5 * 864e5,
    questions: [
      { id: uid(), type: 'mcq', content: 'Căn bậc hai số học của $49$ là:', options: ['$-7$', '$7$', '$\\pm 7$', '$49$'], answer: 1, explanation: 'Căn bậc hai số học là số không âm: $\\sqrt{49}=7$.', points: 2 },
      { id: uid(), type: 'mcq', content: 'Biểu thức $\\sqrt{x-3}$ xác định khi:', options: ['$x < 3$', '$x \\le 3$', '$x \\ge 3$', '$x > 3$'], answer: 2, explanation: 'Cần $x-3 \\ge 0 \\Leftrightarrow x \\ge 3$.', points: 2 },
      { id: uid(), type: 'mcq', content: 'Kết quả của $\\sqrt{12}\\cdot\\sqrt{3}$ là:', options: ['$6$', '$36$', '$\\sqrt{15}$', '$9$'], answer: 0, explanation: '$\\sqrt{12\\cdot 3}=\\sqrt{36}=6$.', points: 2 },
      { id: uid(), type: 'essay', content: 'Rút gọn biểu thức $A = \\sqrt{50} - 3\\sqrt{8} + \\sqrt{18}$.', sampleAnswer: '$\\sqrt{50}=5\\sqrt{2}$, $3\\sqrt{8}=6\\sqrt{2}$, $\\sqrt{18}=3\\sqrt{2}$. Vậy $A=5\\sqrt{2}-6\\sqrt{2}+3\\sqrt{2}=2\\sqrt{2}$.', points: 4 },
    ],
  }

  const examMath8: Exam = {
    id: uid(),
    ownerId: teacher.id,
    title: 'Ôn tập Toán 8 – Hằng đẳng thức đáng nhớ',
    grade: 8,
    subjectId: 'toan',
    durationMin: 15,
    source: 'manual',
    isSample: true,
    createdAt: now - 340 * 864e5,
    updatedAt: now - 340 * 864e5,
    questions: [
      { id: uid(), type: 'mcq', content: 'Khai triển $(x + 3)^2$ bằng:', options: ['$x^2 + 9$', '$x^2 + 3x + 9$', '$x^2 + 6x + 9$', '$x^2 - 6x + 9$'], answer: 2, explanation: '$(a+b)^2 = a^2 + 2ab + b^2$.', points: 5 },
      { id: uid(), type: 'mcq', content: 'Phân tích $x^2 - 16$ thành nhân tử:', options: ['$(x-4)^2$', '$(x-4)(x+4)$', '$(x-8)(x+2)$', '$(x+4)^2$'], answer: 1, explanation: '$a^2 - b^2 = (a-b)(a+b)$.', points: 5 },
    ],
  }

  const examMath3: Exam = {
    id: uid(),
    ownerId: teacher.id,
    title: 'Luyện tập Toán 3 – Phép nhân, chia trong phạm vi 100',
    grade: 3,
    subjectId: 'toan',
    durationMin: 15,
    source: 'manual',
    isSample: true,
    createdAt: now - 4 * 864e5,
    updatedAt: now - 4 * 864e5,
    questions: [
      { id: uid(), type: 'mcq', content: 'Kết quả của phép tính $7 \\times 8$ là:', options: ['54', '56', '64', '48'], answer: 1, explanation: 'Theo bảng nhân 7: $7 \\times 8 = 56$.', points: 2.5 },
      { id: uid(), type: 'mcq', content: 'Một hộp có 6 cái bánh. Hỏi 9 hộp như thế có bao nhiêu cái bánh?', options: ['45 cái', '54 cái', '63 cái', '15 cái'], answer: 1, explanation: 'Số bánh là $6 \\times 9 = 54$ (cái).', points: 2.5 },
      { id: uid(), type: 'mcq', content: 'Chu vi hình vuông có cạnh dài $8\\text{ cm}$ là:', options: ['$16\\text{ cm}$', '$24\\text{ cm}$', '$32\\text{ cm}$', '$64\\text{ cm}$'], answer: 2, explanation: 'Chu vi hình vuông bằng cạnh nhân 4: $8 \\times 4 = 32\\text{ cm}$.', points: 2.5 },
      { id: uid(), type: 'essay', content: 'Lan có 48 nhãn vở, Lan chia đều cho 6 bạn. Hỏi mỗi bạn được bao nhiêu nhãn vở? Trình bày lời giải.', sampleAnswer: 'Số nhãn vở mỗi bạn nhận được là: $48 : 6 = 8$ (nhãn vở). Đáp số: 8 nhãn vở.', points: 2.5 },
    ],
  }

  const examEng9: Exam = {
    id: uid(),
    ownerId: teacher.id,
    title: 'Tiếng Anh 9 – Ôn tập Thì & Câu điều kiện',
    grade: 9,
    subjectId: 'tieng-anh',
    durationMin: 15,
    source: 'ai',
    isSample: true,
    createdAt: now - 3 * 864e5,
    updatedAt: now - 3 * 864e5,
    questions: [
      { id: uid(), type: 'mcq', content: 'She ______ English since she was six years old.', options: ['learns', 'learned', 'has learned', 'is learning'], answer: 2, explanation: 'Có "since + mốc quá khứ" nên dùng thì Hiện tại hoàn thành (has learned).', points: 3 },
      { id: uid(), type: 'mcq', content: 'If it ______ tomorrow, we will stay at home.', options: ['rains', 'rained', 'will rain', 'raining'], answer: 0, explanation: 'Câu điều kiện loại 1: If + S + V(hiện tại đơn), S + will + V.', points: 3 },
      { id: uid(), type: 'essay', content: 'Viết lại câu sau sang câu bị động: "People speak English all over the world."', sampleAnswer: 'English is spoken all over the world.', points: 4 },
    ],
  }

  const examHist12: Exam = {
    id: uid(),
    ownerId: teacher.id,
    title: 'Lịch sử 12 – Cách mạng tháng Tám năm 1945',
    grade: 12,
    subjectId: 'lich-su',
    durationMin: 15,
    source: 'ai',
    isSample: true,
    createdAt: now - 2 * 864e5,
    updatedAt: now - 2 * 864e5,
    questions: [
      { id: uid(), type: 'mcq', content: 'Ngày 2/9/1945 gắn liền với sự kiện lịch sử nào sau đây?', options: ['Tổng khởi nghĩa ở Hà Nội', 'Bác Hồ đọc Tuyên ngôn Độc lập', 'Nhật đảo chính Pháp', 'Chiến thắng Điện Biên Phủ'], answer: 1, explanation: 'Ngày 2/9/1945 tại Quảng trường Ba Đình, Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập khai sinh nước Việt Nam Dân chủ Cộng hoà.', points: 3 },
      { id: uid(), type: 'mcq', content: 'Thời cơ khách quan thuận lợi của Cách mạng tháng Tám năm 1945 xuất hiện khi:', options: ['Phát xít Đức đầu hàng', 'Phát xít Nhật đầu hàng Đồng minh không điều kiện', 'Chiến tranh thế giới thứ hai bùng nổ', 'Quân Đồng minh vào Đông Dương'], answer: 1, explanation: 'Tháng 8/1945, phát xít Nhật đầu hàng Đồng minh tạo ra thời cơ "ngàn năm có một".', points: 3 },
      { id: uid(), type: 'essay', content: 'Nêu ngắn gọn 3 ý nghĩa lịch sử quan trọng của Cách mạng tháng Tám năm 1945.', sampleAnswer: '1) Phá tan xiềng xích nô lệ của thực dân Pháp và phát xít Nhật, lật đổ chế độ phong kiến. 2) Khai sinh nước Việt Nam Dân chủ Cộng hoà – nhà nước công nông đầu tiên ở Đông Nam Á. 3) Mở ra kỷ nguyên độc lập, tự do cho dân tộc Việt Nam.', points: 4 },
    ],
  }

  db.exams.insert(examMath9)
  db.exams.insert(examMath8)
  db.exams.insert(examMath3)
  db.exams.insert(examEng9)
  db.exams.insert(examHist12)

  const cls = db.classes.insert({
    id: uid(),
    teacherId: teacher.id,
    name: 'Toán 9 – Ôn thi vào 10 (tối T3, T5)',
    grade: 9,
    subjectId: 'toan',
    code: 'TOAN9A',
    meetLink: 'https://meet.google.com/',
    schedule: 'Thứ 3 & Thứ 5, 19:30 – 21:00',
    description: 'Lớp ôn luyện chuyên đề Đại số & Hình học lớp 9.',
    isPublic: true,
    studentIds: [students[1].id],
    createdAt: now - 4 * 864e5,
  })
  db.assignments.insert({ id: uid(), classId: cls.id, examId: examMath9.id, dueAt: now + 7 * 864e5, createdAt: now - 3 * 864e5 })
  db.messages.insert({ id: uid(), classId: cls.id, userId: teacher.id, kind: 'announcement', text: 'Chào cả lớp! Tối thứ 3 mình học chuyên đề Căn bậc hai, các em làm bài kiểm tra 15 phút trước nhé.', createdAt: now - 3 * 864e5 })

  db.classes.insert({
    id: uid(),
    teacherId: teacher.id,
    name: 'Lấy lại gốc Toán THPT (Lớp mở tự do)',
    grade: 0,
    subjectId: 'toan',
    code: 'GOC12A',
    meetLink: 'https://meet.jit.si/sgkbot-toan-thpt',
    schedule: 'Thứ 7, 20:00 – 21:30',
    description: 'Lớp mở miễn phí dành cho người học tự do hệ thống lại Hàm số, Đạo hàm, Tích phân.',
    isPublic: true,
    studentIds: [learner.id],
    createdAt: now - 2 * 864e5,
  })

  // Bài nộp năm hiện tại + năm trước (để thấy rõ lưu trữ lịch sử nhiều năm học!)
  db.submissions.insert({
    id: uid(),
    examId: examMath8.id,
    userId: students[1].id, // Bảo Ngọc hồi học lớp 8 năm ngoái
    answers: { [examMath8.questions[0].id]: 2, [examMath8.questions[1].id]: 1 },
    essayGrades: {},
    score: 10,
    maxScore: 10,
    grade: 8,
    schoolYear: Y - 1,
    submittedAt: now - 320 * 864e5,
  })
  db.submissions.insert({
    id: uid(),
    examId: examMath3.id,
    userId: students[0].id,
    answers: { [examMath3.questions[0].id]: 1, [examMath3.questions[1].id]: 1, [examMath3.questions[2].id]: 2, [examMath3.questions[3].id]: '48 : 6 = 8 nhãn vở' },
    essayGrades: { [examMath3.questions[3].id]: { score: 2.5, feedback: 'Lời giải chính xác và rõ ràng!' } },
    score: 10,
    maxScore: 10,
    grade: 3,
    schoolYear: Y,
    submittedAt: now - 2 * 864e5,
  })
  db.submissions.insert({
    id: uid(),
    examId: examEng9.id,
    userId: students[1].id,
    answers: { [examEng9.questions[0].id]: 2, [examEng9.questions[1].id]: 0, [examEng9.questions[2].id]: 'English is spoken all over the world.' },
    essayGrades: { [examEng9.questions[2].id]: { score: 3.5, feedback: 'Đúng cấu trúc bị động hiện tại đơn.' } },
    score: 9.5,
    maxScore: 10,
    grade: 9,
    schoolYear: Y,
    submittedAt: now - 36 * 36e5,
  })
  db.submissions.insert({
    id: uid(),
    examId: examHist12.id,
    userId: students[2].id,
    answers: { [examHist12.questions[0].id]: 1, [examHist12.questions[1].id]: 0, [examHist12.questions[2].id]: 'Khai sinh nước VNDCCH, mở ra kỷ nguyên độc lập.' },
    essayGrades: { [examHist12.questions[2].id]: { score: 3, feedback: 'Nêu được 2 ý chính, cần bổ sung ý nghĩa lật đổ phong kiến.' } },
    score: 6,
    maxScore: 10,
    grade: 12,
    schoolYear: Y,
    submittedAt: now - 18 * 36e5,
  })
  db.submissions.insert({
    id: uid(),
    examId: examHist12.id,
    userId: learner.id,
    answers: { [examHist12.questions[0].id]: 1, [examHist12.questions[1].id]: 1, [examHist12.questions[2].id]: 'Phá tan ách đô hộ Pháp-Nhật, khai sinh VNDCCH, mở ra kỷ nguyên độc lập.' },
    essayGrades: { [examHist12.questions[2].id]: { score: 3.5, feedback: 'Đủ 3 ý trọng tâm, trình bày mạch lạc.' } },
    score: 9.5,
    maxScore: 10,
    grade: 12,
    schoolYear: Y,
    submittedAt: now - 8 * 36e5,
  })

  // Phiên chat nhiều năm học
  db.chats.insert({
    id: uid(),
    userId: students[1].id, // Bảo Ngọc năm lớp 8
    branch: 'tu-nhien',
    subjectId: 'toan',
    grade: 8,
    schoolYear: Y - 1,
    title: '7 hằng đẳng thức đáng nhớ lớp 8',
    messages: [
      { role: 'user', text: 'Nhắc lại các hằng đẳng thức bình phương giúp em' },
      { role: 'model', text: 'Ba hằng đẳng thức hay dùng nhất:\n$$(a + b)^2 = a^2 + 2ab + b^2$$\n$$(a - b)^2 = a^2 - 2ab + b^2$$\n$$a^2 - b^2 = (a - b)(a + b)$$' },
    ],
    createdAt: now - 310 * 864e5,
    updatedAt: now - 310 * 864e5,
  })
  db.chats.insert({
    id: uid(),
    userId: students[1].id, // Bảo Ngọc năm lớp 9
    branch: 'tu-nhien',
    subjectId: 'toan',
    grade: 9,
    schoolYear: Y,
    title: 'Giải phương trình bậc hai bằng công thức nghiệm',
    messages: [
      { role: 'user', text: 'Nhắc lại công thức nghiệm phương trình bậc hai giúp em' },
      { role: 'model', text: 'Với $ax^2 + bx + c = 0$ ($a \\ne 0$), ta tính $\\Delta = b^2 - 4ac$. Nếu $\\Delta > 0$ thì $$x_{1,2} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$$' },
    ],
    createdAt: now - 24 * 36e5,
    updatedAt: now - 24 * 36e5,
  })
  db.chats.insert({
    id: uid(),
    userId: students[2].id, // Quốc Huy năm lớp 11
    branch: 'tu-nhien',
    subjectId: 'toan',
    grade: 11,
    schoolYear: Y - 1,
    title: 'Bảng đạo hàm cơ bản lớp 11',
    messages: [
      { role: 'user', text: 'Tóm tắt công thức đạo hàm cơ bản lớp 11' },
      { role: 'model', text: '$$(x^n)\' = nx^{n-1},\\quad (\\sin x)\' = \\cos x,\\quad (\\cos x)\' = -\\sin x$$' },
    ],
    createdAt: now - 300 * 864e5,
    updatedAt: now - 300 * 864e5,
  })
  db.chats.insert({
    id: uid(),
    userId: learner.id,
    branch: 'ngoai-ngu',
    subjectId: 'tieng-trung',
    grade: 0,
    schoolYear: Y,
    title: 'Phân biệt 不 (bù) và 没 (méi) trong tiếng Trung',
    messages: [
      { role: 'user', text: 'Phân biệt 不 và 没 giúp mình' },
      { role: 'model', text: '**不 (bù)** phủ định hiện tại/tương lai/thói quen; **没 (méi)** phủ định việc đã xảy ra trong quá khứ hoặc sở hữu.', isFallback: true },
    ],
    createdAt: now - 12 * 36e5,
    updatedAt: now - 12 * 36e5,
  })
  db.chats.insert({
    id: uid(),
    userId: students[2].id, // Quốc Huy năm lớp 12
    branch: 'xa-hoi',
    subjectId: 'lich-su',
    grade: 12,
    schoolYear: Y,
    title: 'Tóm tắt mốc lịch sử 1945–1975',
    messages: [
      { role: 'user', text: 'Tóm tắt 3 mốc lớn giai đoạn 1945–1975' },
      { role: 'model', text: '1) **2/9/1945**: Tuyên ngôn Độc lập. 2) **7/5/1954**: Chiến thắng Điện Biên Phủ. 3) **30/4/1975**: Thống nhất đất nước.' },
    ],
    createdAt: now - 6 * 36e5,
    updatedAt: now - 6 * 36e5,
  })

  db.roadmaps.insert({
    id: uid(),
    userId: learner.id,
    title: 'Lộ trình 4 tuần lấy gốc & ôn thi Toán THPT',
    goal: 'Ôn thi Tốt nghiệp THPT / Đại học',
    grade: 0,
    subjectId: 'toan',
    weeks: 4,
    createdAt: now - 3 * 864e5,
    steps: [
      { id: uid(), week: 1, title: 'Hàm số, Đạo hàm & Cực trị', topics: ['Quy tắc tính đạo hàm cơ bản', 'Tính đơn điệu & cực trị hàm bậc 3, bậc 4', 'Tiệm cận và đọc đồ thị'], practiceHint: 'Tạo đề 10 câu trắc nghiệm nhận biết – thông hiểu về Cực trị hàm số', done: true },
      { id: uid(), week: 2, title: 'Mũ & Logarit', topics: ['Công thức biến đổi luỹ thừa & logarit', 'Phương trình, bất phương trình mũ – logarit'], practiceHint: 'Luyện 10 câu biến đổi logarit & giải phương trình mũ cơ bản', done: false },
      { id: uid(), week: 3, title: 'Nguyên hàm – Tích phân', topics: ['Bảng nguyên hàm cơ bản', 'Phương pháp đổi biến & từng phần', 'Ứng dụng tính diện tích, thể tích'], practiceHint: 'Giải 8 câu tích phân cơ bản bằng công thức Newton–Leibniz', done: false },
      { id: uid(), week: 4, title: 'Hình học Oxyz & Tổng ôn đề thi thử', topics: ['Toạ độ điểm, vectơ, mặt phẳng, đường thẳng', 'Giải trọn bộ đề thi thử 50 phút'], practiceHint: 'Tự sinh 2 đề tổng hợp mức độ Ôn thi tốt nghiệp THPT', done: false },
    ],
  })
}
