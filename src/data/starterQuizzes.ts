import type { Quiz } from '../types/quiz';

export function buildStarterQuizzes(creatorId: string, creatorName: string): Quiz[] {
  const now = Date.now();
  return [
    {
      id: 'starter_physics_optics',
      title: 'Quang học & Sóng ánh sáng — Ôn tập nhanh',
      description:
        'Bộ câu hỏi kiểm tra hiểu biết về tán sắc ánh sáng, giao thoa khe Y-âng và hiện tượng quang điện với 5 dạng câu hỏi tương tác.',
      subject: 'Vật lý',
      gradeLevel: 'THPT (Lớp 10-12)',
      coverKey: 'science',
      visibility: 'public',
      creatorId,
      creatorName,
      playCount: 14,
      createdAt: now - 3600_000 * 6,
      updatedAt: now - 3600_000 * 6,
      questions: [
        {
          id: 'phy_q1',
          type: 'single_choice',
          prompt:
            'Khi chiếu một chùm ánh sáng trắng hẹp qua lăng kính thủy tinh, tia sáng đơn sắc nào bị lệch ít nhất so với phương tia tới?',
          options: [
            { id: 'phy_q1_a', text: 'Ánh sáng đỏ', isCorrect: true },
            { id: 'phy_q1_b', text: 'Ánh sáng tím', isCorrect: false },
            { id: 'phy_q1_c', text: 'Ánh sáng lục', isCorrect: false },
            { id: 'phy_q1_d', text: 'Ánh sáng lam', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 30,
          points: 1000,
          explanation:
            'Chiết suất của thủy tinh đối với ánh sáng đỏ là nhỏ nhất nên tia đỏ bị khúc xạ và lệch ít nhất.',
        },
        {
          id: 'phy_q2',
          type: 'multi_select',
          prompt:
            'Chọn TẤT CẢ các bức xạ thuộc thang sóng điện từ có bước sóng nhỏ hơn ánh sáng tím:',
          options: [
            { id: 'phy_q2_a', text: 'Tia tử ngoại (UV)', isCorrect: true },
            { id: 'phy_q2_b', text: 'Tia hồng ngoại (IR)', isCorrect: false },
            { id: 'phy_q2_c', text: 'Tia X (Rơn-ghen)', isCorrect: true },
            { id: 'phy_q2_d', text: 'Sóng vô tuyến', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 45,
          points: 1500,
          explanation:
            'Tia tử ngoại, tia X và tia gamma đều có bước sóng ngắn hơn ánh sáng tím (nhỏ hơn 380 nm).',
        },
        {
          id: 'phy_q3',
          type: 'true_false',
          prompt:
            'Trong chân không, mọi ánh sáng đơn sắc từ đỏ đến tím đều truyền đi với cùng một tốc độ c ≈ 3×10⁸ m/s.',
          options: [
            { id: 'phy_q3_t', text: 'Đúng', isCorrect: true },
            { id: 'phy_q3_f', text: 'Sai', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 20,
          points: 1000,
          explanation:
            'Chiết suất của chân không bằng 1 đối với mọi tần số, vì vậy tốc độ truyền của mọi sóng điện từ trong chân không đều bằng c.',
        },
        {
          id: 'phy_q4',
          type: 'fill_blank',
          prompt:
            'Trong thí nghiệm Y-âng có a = 1 mm, D = 2 m và bước sóng λ = 0,5 μm. Khoảng vân i bằng bao nhiêu milimét (chỉ nhập số)?',
          options: [],
          acceptedAnswers: ['1', '1.0', '1,0'],
          timeLimit: 45,
          points: 1500,
          explanation: 'Áp dụng công thức i = λD / a = (0,5 × 2) / 1 = 1 mm.',
        },
        {
          id: 'phy_q5',
          type: 'poll',
          prompt:
            'Chuyên đề Vật lý nào bạn muốn luyện tập sâu hơn trong buổi học tới?',
          options: [
            { id: 'phy_q5_a', text: 'Dao động cơ & Con lắc', isCorrect: false },
            { id: 'phy_q5_b', text: 'Dòng điện xoay chiều', isCorrect: false },
            { id: 'phy_q5_c', text: 'Sóng ánh sáng & Lượng tử', isCorrect: false },
            { id: 'phy_q5_d', text: 'Vật lý hạt nhân', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 20,
          points: 0,
          explanation: 'Câu hỏi khảo sát giúp giáo viên điều chỉnh nội dung buổi học kế tiếp.',
        },
      ],
    },
    {
      id: 'starter_math_geometry',
      title: 'Hình học không gian & Tọa độ Oxyz',
      description:
        'Luyện tập công thức thể tích khối đa diện, phương trình mặt phẳng và kỹ năng tính nhanh tọa độ trong không gian.',
      subject: 'Toán học',
      gradeLevel: 'THPT (Lớp 10-12)',
      coverKey: 'math',
      visibility: 'public',
      creatorId,
      creatorName,
      playCount: 22,
      createdAt: now - 3600_000 * 12,
      updatedAt: now - 3600_000 * 12,
      questions: [
        {
          id: 'math_q1',
          type: 'single_choice',
          prompt:
            'Thể tích V của một khối chóp có diện tích đáy B và chiều cao h được tính bằng công thức nào?',
          options: [
            { id: 'math_q1_a', text: 'V = (1/3) · B · h', isCorrect: true },
            { id: 'math_q1_b', text: 'V = B · h', isCorrect: false },
            { id: 'math_q1_c', text: 'V = (1/2) · B · h', isCorrect: false },
            { id: 'math_q1_d', text: 'V = (4/3) · B · h', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 20,
          points: 1000,
          explanation: 'Thể tích khối chóp luôn bằng một phần ba tích diện tích đáy và chiều cao.',
        },
        {
          id: 'math_q2',
          type: 'fill_blank',
          prompt:
            'Trong không gian Oxyz, vectơ pháp tuyến của mặt phẳng (P): 2x - 3y + z - 5 = 0 có cao độ (thành phần z) bằng bao nhiêu?',
          options: [],
          acceptedAnswers: ['1'],
          timeLimit: 30,
          points: 1000,
          explanation: 'Vectơ pháp tuyến là n = (2; -3; 1) nên thành phần z bằng 1.',
        },
        {
          id: 'math_q3',
          type: 'multi_select',
          prompt:
            'Những khối đa diện đều nào sau đây có tất cả các mặt là tam giác đều?',
          options: [
            { id: 'math_q3_a', text: 'Tứ diện đều (loại {3;3})', isCorrect: true },
            { id: 'math_q3_b', text: 'Khối lập phương (loại {4;3})', isCorrect: false },
            { id: 'math_q3_c', text: 'Bát diện đều (loại {3;4})', isCorrect: true },
            { id: 'math_q3_d', text: 'Hai mươi mặt đều (loại {3;5})', isCorrect: true },
          ],
          acceptedAnswers: [],
          timeLimit: 45,
          points: 1500,
          explanation:
            'Có 3 khối đa diện đều có mặt tam giác đều: tứ diện đều, bát diện đều và khối 20 mặt đều.',
        },
        {
          id: 'math_q4',
          type: 'true_false',
          prompt:
            'Hai vectơ u = (1; 2; -1) và v = (2; -1; 0) vuông góc với nhau trong không gian Oxyz.',
          options: [
            { id: 'math_q4_t', text: 'Đúng', isCorrect: true },
            { id: 'math_q4_f', text: 'Sai', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 25,
          points: 1000,
          explanation: 'Tích vô hướng u · v = 1×2 + 2×(-1) + (-1)×0 = 0 nên hai vectơ vuông góc.',
        },
      ],
    },
    {
      id: 'starter_world_history',
      title: 'Lịch sử Thế giới Cận - Hiện đại',
      description:
        'Các cột mốc lớn của Cách mạng công nghiệp, trật tự thế giới thế kỷ XX và tiến trình hội nhập khu vực Đông Nam Á.',
      subject: 'Lịch sử',
      gradeLevel: 'THPT (Lớp 10-12)',
      coverKey: 'history',
      visibility: 'public',
      creatorId,
      creatorName,
      playCount: 9,
      createdAt: now - 3600_000 * 24,
      updatedAt: now - 3600_000 * 24,
      questions: [
        {
          id: 'his_q1',
          type: 'single_choice',
          prompt: 'Hiệp hội các quốc gia Đông Nam Á (ASEAN) chính thức được thành lập tại thủ đô nào năm 1967?',
          options: [
            { id: 'his_q1_a', text: 'Băng Cốc (Thái Lan)', isCorrect: true },
            { id: 'his_q1_b', text: 'Jakarta (Indonesia)', isCorrect: false },
            { id: 'his_q1_c', text: 'Singapore', isCorrect: false },
            { id: 'his_q1_d', text: 'Manila (Philippines)', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 25,
          points: 1000,
          explanation:
            'ASEAN được thành lập ngày 8/8/1967 tại Băng Cốc với 5 quốc gia sáng lập.',
        },
        {
          id: 'his_q2',
          type: 'fill_blank',
          prompt: 'Việt Nam chính thức gia nhập tổ chức ASEAN vào năm nào?',
          options: [],
          acceptedAnswers: ['1995'],
          timeLimit: 25,
          points: 1000,
          explanation: 'Ngày 28/7/1995, Việt Nam trở thành thành viên thứ 7 của ASEAN.',
        },
        {
          id: 'his_q3',
          type: 'true_false',
          prompt: 'Cách mạng công nghiệp lần thứ nhất khởi phát đầu tiên tại nước Anh vào nửa sau thế kỷ XVIII.',
          options: [
            { id: 'his_q3_t', text: 'Đúng', isCorrect: true },
            { id: 'his_q3_f', text: 'Sai', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 20,
          points: 1000,
          explanation: 'Nước Anh hội đủ điều kiện về vốn, nhân công và tiến bộ kỹ thuật (máy hơi nước James Watt).',
        },
      ],
    },
    {
      id: 'starter_literature_arts',
      title: 'Văn học Việt Nam Hiện đại — Tác phẩm tiêu biểu',
      description:
        'Nhận diện tác giả, phong cách nghệ thuật và các chi tiết đặc sắc trong chương trình Ngữ văn phổ thông.',
      subject: 'Ngữ văn',
      gradeLevel: 'THPT (Lớp 10-12)',
      coverKey: 'literature',
      visibility: 'public',
      creatorId,
      creatorName,
      playCount: 11,
      createdAt: now - 3600_000 * 36,
      updatedAt: now - 3600_000 * 36,
      questions: [
        {
          id: 'lit_q1',
          type: 'single_choice',
          prompt: 'Bài thơ "Tây Tiến" với bút pháp lãng mạn và cảm hứng bi tráng là sáng tác của nhà thơ nào?',
          options: [
            { id: 'lit_q1_a', text: 'Quang Dũng', isCorrect: true },
            { id: 'lit_q1_b', text: 'Tố Hữu', isCorrect: false },
            { id: 'lit_q1_c', text: 'Chính Hữu', isCorrect: false },
            { id: 'lit_q1_d', text: 'Nguyễn Khoa Điềm', isCorrect: false },
          ],
          acceptedAnswers: [],
          timeLimit: 20,
          points: 1000,
          explanation: 'Quang Dũng sáng tác bài thơ "Tây Tiến" năm 1948 tại Phù Lưu Chanh.',
        },
        {
          id: 'lit_q2',
          type: 'multi_select',
          prompt: 'Những tác phẩm nào sau đây thuộc thể loại truyện ngắn?',
          options: [
            { id: 'lit_q2_a', text: 'Vợ nhặt (Kim Lân)', isCorrect: true },
            { id: 'lit_q2_b', text: 'Chiếc thuyền ngoài xa (Nguyễn Minh Châu)', isCorrect: true },
            { id: 'lit_q2_c', text: 'Người lái đò Sông Đà (Nguyễn Tuân)', isCorrect: false },
            { id: 'lit_q2_d', text: 'Vợ chồng A Phủ (Tô Hoài)', isCorrect: true },
          ],
          acceptedAnswers: [],
          timeLimit: 35,
          points: 1500,
          explanation: '"Người lái đò Sông Đà" thuộc thể loại tùy bút; ba tác phẩm còn lại là truyện ngắn.',
        },
        {
          id: 'lit_q3',
          type: 'fill_blank',
          prompt: 'Tác giả của tập thơ "Nhật ký trong tù" là ai (nhập họ tên phổ biến)?',
          options: [],
          acceptedAnswers: ['hồ chí minh', 'ho chi minh', 'nguyễn ái quốc', 'nguyen ai quoc'],
          timeLimit: 25,
          points: 1000,
          explanation: 'Tập thơ gồm 133 bài thơ chữ Hán do Chủ tịch Hồ Chí Minh sáng tác năm 1942-1943.',
        },
      ],
    },
  ];
}
