import type { ExamPrintTemplateConfig, ExamPrintSection } from "@/lib/exam-print-templates";
import type { PaperQuestion, PaperVersion } from "@/lib/exam-paper";
import { presetConfig } from "@/lib/exam-template-presets";
import { ROMAN, thptPartOf } from "@/lib/thpt";

const passage = "Đọc văn bản sau:\nMỗi sáng, con đường nhỏ trước nhà lại rộn tiếng bước chân đến trường. Có hôm trời mưa, người thợ sửa xe đầu ngõ đặt một tấm ván qua vũng nước để học sinh đi qua. Không ai nhờ, cũng chẳng ai trả công. Ông chỉ cười: ‘Đường khô thì các cháu đến lớp vui hơn’. Từ việc nhỏ ấy, tôi hiểu rằng trách nhiệm với cộng đồng bắt đầu bằng sự quan tâm đến những người ở quanh mình.\n(Văn bản do hệ thống biên soạn để minh họa bố cục, không phải ngữ liệu của đề thi chính thức.)";
const reading = ["Xác định ngôi kể được sử dụng trong văn bản.","Chỉ ra hành động thể hiện sự quan tâm của người thợ sửa xe đối với học sinh.","Nêu tác dụng của chi tiết người thợ sửa xe không nhận tiền công.","Anh/chị hiểu như thế nào về ý kiến: ‘Trách nhiệm với cộng đồng bắt đầu bằng sự quan tâm đến những người ở quanh mình’ ?","Từ văn bản, hãy rút ra một thông điệp có ý nghĩa với bản thân và giải thích ngắn gọn."];
const facts: Record<string,{stem:string; answers:string[]; correct:number}[]> = {
 "Toán học":[
 {stem:"Đạo hàm của hàm số y = x³ − 3x² + 2 là biểu thức nào sau đây?",answers:["3x² − 6x","x² − 6x","3x² − 3x","3x − 6"],correct:0},
 {stem:"Hàm số f(x) = x³ − 3x đồng biến trên khoảng nào sau đây?",answers:["(1; +∞)","(−1; 1)","(−∞; 1)","(0; 1)"],correct:0},
 {stem:"Giá trị lớn nhất của hàm số f(x) = x³ − 3x trên đoạn [−2; 3] bằng bao nhiêu?",answers:["18","2","−2","0"],correct:0},
 {stem:"Tính giá trị của tích phân I = ∫₀¹ (2x + 3) dx.",answers:["4","3","5","2"],correct:0},
 {stem:"Giá trị của log₂8 bằng bao nhiêu?",answers:["3","2","4","8"],correct:0},
 {stem:"Trong không gian Oxyz, cho A(1; 2; 3) và B(3; 1; 5). Tọa độ vectơ AB là",answers:["(2; −1; 2)","(4; 3; 8)","(−2; 1; −2)","(2; 1; 2)"],correct:0},
 {stem:"Mặt cầu có tâm I(1; −2; 3), bán kính 4 có phương trình nào sau đây?",answers:["(x − 1)² + (y + 2)² + (z − 3)² = 16","(x − 1)² + (y + 2)² + (z − 3)² = 4","(x + 1)² + (y − 2)² + (z + 3)² = 16","(x − 1)² + (y − 2)² + (z − 3)² = 8"],correct:0},
 {stem:"Hai biến cố A, B độc lập có P(A) = 0,4 và P(B) = 0,5. Tính P(A ∩ B).",answers:["0,2","0,9","0,1","0,4"],correct:0},
 {stem:"Cho cấp số cộng có u₁ = 3 và công sai d = 2. Số hạng u₅ bằng bao nhiêu?",answers:["11","13","9","15"],correct:0},
 {stem:"Một khối lăng trụ có diện tích đáy 6 cm² và chiều cao 5 cm. Thể tích khối lăng trụ bằng",answers:["30 cm³","10 cm³","15 cm³","11 cm³"],correct:0},
 {stem:"Vectơ nào sau đây là một vectơ pháp tuyến của mặt phẳng 2x − y + 3z − 1 = 0?",answers:["(2; −1; 3)","(2; 1; 3)","(−1; 3; 2)","(2; −1; −3)"],correct:0},
 {stem:"Số trung bình cộng của mẫu số liệu 4; 6; 8; 10 bằng bao nhiêu?",answers:["7","6","8","9"],correct:0}],
 "Lịch sử":[{stem:"Hiệp hội các quốc gia Đông Nam Á (ASEAN) được thành lập vào năm nào?",answers:["1967","1945","1975","1995"],correct:0},{stem:"Sự kiện nào đánh dấu sự ra đời của nước Việt Nam Dân chủ Cộng hòa?",answers:["Lễ Tuyên ngôn Độc lập ngày 2/9/1945","Chiến thắng Điện Biên Phủ năm 1954","Hiệp định Paris năm 1973","Đại thắng mùa Xuân năm 1975"],correct:0}],
 "Vật lí":[{stem:"Đại lượng nào có đơn vị là jun (J) trong hệ SI?",answers:["Năng lượng","Công suất","Cường độ dòng điện","Hiệu điện thế"],correct:0}],
 "Hóa học":[{stem:"Ở điều kiện thường, dung dịch nào sau đây làm quỳ tím chuyển sang màu đỏ?",answers:["Dung dịch HCl","Dung dịch NaOH","Dung dịch NaCl","Dung dịch KCl"],correct:0}],
 "Sinh học":[{stem:"Trong tế bào nhân thực, bào quan nào là nơi diễn ra phần lớn quá trình hô hấp tế bào?",answers:["Ti thể","Ribosome","Bộ máy Golgi","Không bào"],correct:0}],
 "Địa lí":[{stem:"Vùng nào sau đây có diện tích trồng lúa lớn nhất nước ta?",answers:["Đồng bằng sông Cửu Long","Tây Nguyên","Đông Nam Bộ","Trung du và miền núi Bắc Bộ"],correct:0}],
 "Tiếng Anh":[{stem:"Read the notice and choose the best answer: ‘The library closes at 5 p.m. Please return all books before closing time.’ What should readers do?",answers:["Return books before 5 p.m.","Arrive after 5 p.m.","Keep every book at home.","Close the library themselves."],correct:0},{stem:"Choose the best answer: If students practise regularly, they ___ more confident when speaking English.",answers:["will become","became","had become","have been becoming"],correct:0}],
};

function sample(section: ExamPrintSection, subject: string, index: number, part: number): PaperQuestion {
 const n=index+2, q:PaperQuestion={id:`sample-${part}-${index}`,type:section.type,content:"",options:[],correctOptionIds:[],points:section.points/section.count};
 const literature=subject==="Ngữ văn";
 if(literature){
  q.content=part===0?reading[index%reading.length]:index===0?"Viết đoạn văn nghị luận (khoảng 200 chữ) trình bày suy nghĩ của anh/chị về ý nghĩa của những việc làm nhỏ có ích cho cộng đồng.":"Viết bài văn nghị luận (khoảng 600 chữ) phân tích hình ảnh người thợ sửa xe và thông điệp về trách nhiệm trong văn bản ở phần Đọc hiểu.";
  if(part===0 && section.count===5 && section.points===4)q.points=[0.5,0.5,1,1,1][index];
  if(part===1 && section.count===2 && section.points===6)q.points=[2,4][index];
 }else if(section.type==="SINGLE_CHOICE"){
  const pool=facts[subject];const item=pool?.[index%pool.length];
  q.content=item?.stem ?? (subject.includes("Tin học")?"Trong Python, câu lệnh nào dùng để in một thông báo ra màn hình?":subject.includes("Công nghệ")?"Khi sử dụng thiết bị điện, hành động nào sau đây giúp bảo đảm an toàn?":subject.includes("kinh tế")?"Hành vi nào sau đây thể hiện trách nhiệm của công dân trong việc bảo vệ môi trường?":`Đạo hàm của hàm số y = x² + ${n}x tại x = 1 bằng bao nhiêu?`);
  const answers=item?.answers ?? (subject.includes("Tin học")?["print('Hello')","input('Hello')","len('Hello')","range(5)"]:subject.includes("Công nghệ")?["Ngắt nguồn điện trước khi sửa chữa","Chạm tay ướt vào ổ cắm","Dùng dây điện bị hở","Vượt công suất định mức"]:subject.includes("kinh tế")?["Phân loại rác tại nguồn","Đổ rác xuống sông","Đốt rác nơi công cộng","Lãng phí tài nguyên"]:[String(n+2),String(n),String(n+1),String(n+3)]);
  const offset=index%answers.length,ordered=[...answers.slice(offset),...answers.slice(0,offset)];
  q.options=ordered.map((text,i)=>({id:String.fromCharCode(97+i),label:String.fromCharCode(65+i),text}));q.correctOptionIds=[String.fromCharCode(97+((item?.correct??0)-offset+answers.length)%answers.length)];
 }else if(section.type==="TRUE_FALSE_SET"){
  const math=subject==="Toán học";
  if(math){
   const pool=[
    {stem:"Cho hàm số f(x) = x² − 4x + 3. Xét tính đúng sai của các mệnh đề sau.",statements:["f′(x) = 2x − 4.","Đồ thị có trục đối xứng x = 2.","Hàm số có giá trị nhỏ nhất bằng 3.","f(0) = 3."],key:["a","b","d"]},
    {stem:"Trong không gian Oxyz, cho A(1; 0; 0), B(0; 1; 0), C(0; 0; 1). Xét các mệnh đề sau.",statements:["Vectơ AB có tọa độ (−1; 1; 0).","Độ dài AB bằng √2.","Mặt phẳng (ABC) có phương trình x + y + z = 0.","Tam giác ABC là tam giác đều."],key:["a","b","d"]},
    {stem:"Cho hai biến cố độc lập A, B với P(A) = 0,4 và P(B) = 0,5. Xét các mệnh đề sau.",statements:["P(A ∩ B) = 0,2.","P(A ∪ B) = 0,9.","Xác suất của biến cố đối của A bằng 0,6.","P(A | B) = 0,4."],key:["a","c","d"]},
    {stem:"Cho dãy số có số hạng tổng quát uₙ = 2n + 1, với n ≥ 1. Xét các mệnh đề sau.",statements:["u₁ = 3.","Dãy số là một cấp số cộng có công sai bằng 2.","u₅ = 13.","u₁₀ = 21."],key:["a","b","d"]}
   ];const item=pool[index%pool.length];q.content=item.stem;q.options=item.statements.map((text,i)=>({id:String.fromCharCode(97+i),label:String.fromCharCode(97+i),text}));q.correctOptionIds=item.key;return q;
  }
  q.content=math?`Cho hàm số f(x) = x² − ${2*n}x + ${n*n}. Xét tính đúng sai của các mệnh đề sau.`:`Xét những nhận định sau về kiến thức ${subject.toLowerCase()}. Xác định tính đúng sai của từng mệnh đề.`;
  const statements=math?[`f′(x) = 2x − ${2*n}.`,`Đồ thị của f(x) có trục đối xứng x = ${n}.`,`Hàm số đạt giá trị nhỏ nhất bằng ${n}.`,`Hàm số đồng biến trên khoảng (${n}; +∞).`]:subject==="Địa lí"?["Lãnh thổ Việt Nam nằm trong vùng nội chí tuyến bán cầu Bắc.","Nước ta chịu ảnh hưởng của gió mùa.","Tất cả các vùng của nước ta có mùa đông lạnh như nhau.","Thiên nhiên nước ta phân hóa theo độ cao."]:subject==="Lịch sử"?["ASEAN được thành lập năm 1967.","Việt Nam gia nhập ASEAN năm 1995.","ASEAN chỉ có các thành viên thuộc châu Âu.","Hợp tác khu vực là một mục tiêu của ASEAN."]:subject.includes("Tin học")?["Một thuật toán cần có các bước xác định rõ ràng.","Dữ liệu đầu vào có thể ảnh hưởng đến kết quả xử lý.","Mọi chương trình đều cho kết quả đúng với mọi đầu vào.","Kiểm thử giúp phát hiện lỗi trong chương trình."]:subject==="Vật lí"?["Công suất là công thực hiện trong một đơn vị thời gian.","Đơn vị của công suất trong hệ SI là oát.","Công suất và năng lượng luôn có cùng đơn vị.","Khi cùng thực hiện một công, thời gian càng ngắn thì công suất càng lớn."]:subject==="Hóa học"?["Dung dịch HCl có tính axit.","Dung dịch NaOH có tính bazơ.","Mọi dung dịch muối đều có pH bằng 7.","Giấy quỳ tím có thể được dùng để nhận biết một số dung dịch axit, bazơ."]:subject==="Sinh học"?["DNA mang thông tin di truyền.","Gene là một đoạn DNA mang thông tin mã hóa một sản phẩm xác định.","Mọi đột biến đều có lợi cho sinh vật.","Biến dị di truyền cung cấp nguyên liệu cho chọn lọc tự nhiên."]:["Sử dụng tài nguyên tiết kiệm góp phần bảo vệ môi trường.","Tuân thủ pháp luật là trách nhiệm của công dân.","Mọi hành vi gây ô nhiễm đều được phép nếu có lợi nhuận.","Cá nhân có thể góp phần bảo vệ lợi ích chung bằng những hành động cụ thể."];
  q.options=statements.map((text,i)=>({id:String.fromCharCode(97+i),label:String.fromCharCode(97+i),text}));q.correctOptionIds=["a","b","d"];
 }else if(section.type==="SHORT_ANSWER"){
  if(subject==="Toán học"){
   const pool=[{stem:"Tính giá trị của tích phân ∫₀¹ 3x dx. Ghi kết quả dưới dạng số thập phân.",answer:"1,5"},{stem:"Một khối chóp có diện tích đáy 6 cm² và chiều cao 3 cm. Tính thể tích khối chóp theo cm³.",answer:"6"},{stem:"Tìm giá trị nhỏ nhất của hàm số f(x) = x² − 4x + 3 trên tập số thực.",answer:"-1"},{stem:"Trong mặt phẳng Oxy, tính khoảng cách từ gốc tọa độ đến đường thẳng 3x + 4y − 10 = 0.",answer:"2"},{stem:"Tìm trung vị của mẫu số liệu 2; 4; 5; 7; 10.",answer:"5"},{stem:"Một hộp có 3 viên bi đỏ và 2 viên bi xanh. Lấy ngẫu nhiên một viên. Tính xác suất lấy được bi đỏ (dạng số thập phân).",answer:"0,6"}];const item=pool[index%pool.length];q.content=item.stem;q.correctOptionIds=[item.answer];return q;
  }
  q.content=subject==="Toán học"?`Tính giá trị của tích phân ∫₀¹ (${n}x + 2) dx. Viết kết quả dưới dạng số thập phân.`:subject==="Vật lí"?`Một thiết bị thực hiện công ${n*100} J trong 10 s. Tính công suất trung bình của thiết bị theo đơn vị W.`:subject==="Hóa học"?`Một dung dịch HCl có nồng độ mol ${n/10} mol/L và thể tích 0,1 L. Tính số mol HCl có trong dung dịch.`:subject==="Sinh học"?`Một phân tử DNA có ${n*100} nucleotide, trong đó adenine chiếm 20%. Hỏi phân tử đó có bao nhiêu nucleotide loại adenine?`:`Một vùng có dân số ${n} triệu người và diện tích 10 nghìn km². Tính mật độ dân số của vùng (người/km²).`;
  q.correctOptionIds=[String(subject==="Toán học"?n/2+2:subject==="Vật lí"?n*10:subject==="Hóa học"?n/100:subject==="Sinh học"?n*20:n*100)];
 }else q.content=`Giải phương trình x² − ${n+1}x + ${n} = 0. Trình bày các bước giải và kiểm tra lại nghiệm tìm được.`;
 return q;
}

export function templateSampleVersions(config: ExamPrintTemplateConfig): PaperVersion[] {
 const sections=config.sections ?? presetConfig("CHECK_45")!.sections;
 const subject=config.subjectName||"Toán học";
 return [{code:"101",parts:sections.map((section,index)=>({part:thptPartOf(section.type),title:`PHẦN ${ROMAN[index] ?? index+1}. ${section.title}`,instruction:section.instruction || (subject==="Ngữ văn"&&index===0?passage:section.type==="SINGLE_CHOICE"?`Chọn một đáp án đúng cho mỗi câu từ câu 1 đến câu ${section.count}.`:section.type==="SHORT_ANSWER"?"Ghi đáp án vào ô trả lời tương ứng.":section.type==="ESSAY"?"Trình bày bài làm rõ ràng, đầy đủ các bước lập luận.":"Xác định tính đúng sai của từng ý a), b), c), d)."),questions:Array.from({length:Math.min(200,Math.max(0,section.count||0))},(_,i)=>sample(section,subject,i,index))}))}];
}
