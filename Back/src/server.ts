import path from 'path';
import dotenv from 'dotenv';
import app from './app';

// 로컬: 프로젝트 루트 `.env` / Render: 대시보드 Environment
dotenv.config({ path: path.resolve(__dirname, '../../.env') })
dotenv.config()

const PORT = Number(process.env.PORT) || 5000

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server is running on port ${PORT}`)
})
