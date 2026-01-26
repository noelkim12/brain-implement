# Brain Implement

A powerful web-based brainstorming and mind mapping application that integrates with Large Language Models (LLMs) to enhance creative thinking and idea generation.

## 🧠 Features

### Core Features
- **Mind Mapping**: Create, edit, and organize ideas using an interactive node-based interface powered by React Flow
- **Multi-Session Support**: Manage multiple brainstorming sessions simultaneously
- **LLM Integration**: Leverage AI assistants (OpenAI, Anthropic Claude, Google Gemini) to:
  - Auto-generate node expansions
  - Create notes automatically
  - Extract insights from your ideas
- **Local-First Storage**: All data stored locally in IndexedDB using Dexie.js
- **Export/Import**: Export mind maps to Markdown format

### Advanced Brainstorming Techniques
- **Mandal-Art** (만다라트): 3×3 grid-based goal setting and idea expansion
- **SCAMPER**: Systematic creative thinking using 7 perspectives (Substitute, Combine, Adapt, Modify, Put to other uses, Eliminate, Reverse)
- **Freewriting** (프리라이팅): Timed writing sessions with AI-powered keyword extraction
- **Reverse Brainstorming** (역발상): Generate solutions by first identifying failure scenarios
- **5 Whys**: Root cause analysis through iterative questioning
- **Morphological Analysis** (모포로지컬 분석): Explore combinations across multiple attributes
- **5W1H Framework**: Comprehensive idea development (Who, What, When, Where, Why, How)
- **Markdown to MindMap**: Convert markdown documents into visual mind maps
- **Rubber Duck Mode** (러버덕 모드): Conversational debugging and idea refinement

### Technical Features
- **BYOK (Bring Your Own Key)**: Secure API key management for LLM providers
- **Streaming Responses**: Real-time LLM response streaming
- **Token Counting**: Track token usage across different LLM providers
- **Smart Notifications**: Desktop and in-app notifications for LLM request completion
- **Dark/Light Theme**: Customizable UI themes

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ and npm
- Modern web browser with IndexedDB support

### Installation

1. Clone the repository:
```bash
git clone https://github.com/noelkim12/brain-implement.git
cd brain-implement
```

2. Install dependencies:
```bash
npm install
```

3. Start the development server:
```bash
npm run dev:all
```

This will start both the Vite dev server (frontend) and the Hono API server (backend).

The application will be available at `http://localhost:5173`

### Production Build

1. Build the application:
```bash
npm run build
```

2. Start the production server:
```bash
npm start
```

## 🛠️ Development

### Available Scripts

- `npm run dev` - Start Vite development server
- `npm run dev:server` - Start Hono API server with hot reload
- `npm run dev:all` - Start both frontend and backend servers
- `npm run build` - Build for production
- `npm start` - Run production server
- `npm run lint` - Run ESLint
- `npm run typecheck` - Run TypeScript type checking
- `npm run preview` - Preview production build locally

### Project Structure

```
brain-implement/
├── src/
│   ├── components/     # Reusable UI components
│   ├── features/       # Feature-specific modules (mindmap, mandal-art, etc.)
│   ├── stores/         # Zustand state management stores
│   ├── hooks/          # Custom React hooks
│   ├── lib/            # Utilities, DB, and LLM clients
│   └── types/          # TypeScript type definitions
├── server/             # Hono proxy server
│   ├── routes/         # API routes
│   └── lib/            # Server utilities
└── public/             # Static assets
```

### Technology Stack

- **Frontend**: React 19, TypeScript, Vite 6
- **Styling**: Tailwind CSS 4, shadcn/ui components
- **State Management**: Zustand with IndexedDB persistence
- **Database**: Dexie.js (IndexedDB wrapper)
- **Visualization**: React Flow (@xyflow/react)
- **Backend**: Hono (Node.js server)
- **LLM Integration**: Vercel AI SDK
- **Code Quality**: ESLint 9, TypeScript 5

## 🔑 API Key Configuration

Brain Implement uses a BYOK (Bring Your Own Key) approach for LLM providers:

1. Navigate to Settings in the application
2. Add your API keys for the providers you want to use:
   - OpenAI (GPT-4, GPT-3.5, etc.)
   - Anthropic (Claude 3.5, Claude 3, etc.)
   - Google (Gemini Pro, etc.)

API keys are stored locally and never transmitted except to the respective LLM provider APIs.

## 📝 Usage

### Creating a Mind Map

1. Create a new session from the sidebar
2. Click on the canvas to add nodes
3. Connect nodes by dragging between them
4. Double-click nodes to edit text
5. Click nodes to add/edit notes

### Using LLM Features

1. Select a node
2. Use the toolbar to:
   - **Expand Node**: Generate child nodes based on the selected node
   - **Generate Note**: Create detailed notes for the selected node
3. Monitor LLM requests via the notification icon in the top bar

### Exporting

- Click the export button to download your mind map as a Markdown file
- Use JSON export/import for session backup and transfer

## 🐳 Docker Deployment

_(Coming soon in Phase 17)_

## 🖥️ Desktop App

_(Planned for Phase 18 using Tauri 2.x)_

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📄 License

This project is licensed under the GNU General Public License v3.0 - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- [React Flow](https://reactflow.dev/) for the graph visualization library
- [shadcn/ui](https://ui.shadcn.com/) for the beautiful UI components
- [Vercel AI SDK](https://sdk.vercel.ai/) for LLM integration
- [Dexie.js](https://dexie.org/) for IndexedDB management

## 📧 Contact

For questions or feedback, please open an issue on GitHub.

---

Made with ❤️ for creative thinkers
