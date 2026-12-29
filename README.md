
# DevFlow — Developer Workspace

DevFlow is a full-stack project management and team collaboration platform designed for developers to manage projects, organize tasks, collaborate with teams, and track development progress from a centralized workspace.

## Features

- Secure user registration and login
- Dynamic dashboard with project and task analytics
- Personal and shared project management
- Interactive drag-and-drop Kanban board
- Task assignment, priorities, and deadlines
- Team collaboration and member management
- Role-based access control (Owner, Admin, Member)
- Automatic project progress tracking
- Activity tracking with filters and pagination
- User profile and password management
- Responsive dark-themed interface

## Tech Stack

### Frontend
- Next.js
- React
- TypeScript
- Tailwind CSS
- Dnd Kit

### Backend
- Node.js
- Express.js
- MongoDB Atlas
- Mongoose
- JWT Authentication
- bcrypt.js

### Security and Performance
- Role-based authorization
- Password hashing
- JWT session invalidation
- API rate limiting
- Helmet security headers
- Environment-based CORS
- Server-side input validation
- MongoDB transactions
- Concurrent operation protection
- Database indexing
- Activity API optimization

## System Architecture

```mermaid
flowchart TD
    A[Next.js Frontend] --> B[Express REST API]
    B --> C[Authentication and Authorization]
    C --> D[Application Services]
    D --> E[(MongoDB Atlas)]
```

## Project Structure

```text
DevFlow/
├── backend/
│   ├── config/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── utils/
│   ├── .env.example
│   └── server.js
├── frontend/
│   ├── app/
│   ├── public/
│   └── .env.example
├── .gitignore
└── README.md
```

## Getting Started

### Prerequisites

- Node.js
- npm
- MongoDB Atlas account
- Git

### Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file using `.env.example` as a reference and configure your MongoDB connection string and JWT secret.

```bash
npm run dev
```

Backend runs at `http://localhost:5000`.

### Frontend Setup

```bash
cd frontend
npm install
```

Create a `.env.local` file:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

Start the frontend:

```bash
npm run dev
```

Frontend runs at `http://localhost:3000`.

## API Overview

| Endpoint | Purpose |
|---|---|
| /api/auth | Authentication |
| /api/projects | Project management |
| /api/tasks | Task management |
| /api/teams | Team collaboration |
| /api/activities | Activity tracking |
| /api/users | Profile and password management |

## Testing

- Authentication and session invalidation testing
- Role-based authorization testing
- API input validation testing
- Concurrent database operation testing
- Activity privacy testing
- CORS and rate limiting testing
- Production build verification

## Key Engineering Highlights

- Transaction-based database operations to maintain data consistency.
- Concurrent operation protection to reduce race conditions.
- Role-based access control for secure team collaboration.
- Optimized activity endpoints using database aggregation and indexing.
- Automatic invalidation of existing sessions after password changes.
- Separation of frontend and backend for independent deployment.

## Deployment

Live deployment coming soon.

## Author

**Sakshi Jadhav**

Computer Science and Engineering | Full Stack Developer

[LinkedIn](https://www.linkedin.com/in/sakshi-jadhav-098493411)
