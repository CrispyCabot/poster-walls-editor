import { AgentConnectPanel } from '@chrisbridewell/agent-connect';
import { getConfig } from '../config.js';

export function AiAssistantPanel() {
  return (
    <div className="agent-connect">
      <AgentConnectPanel
        appName="Poster Walls Editor"
        serverUrl={`${getConfig().apiUrl}/mcp`}
        intro="Poster Walls Editor has an MCP server, so AI assistants can list, create and change your projects, walls and posters after you sign in. Uploading images still happens in the app. Pick your assistant to see how to connect it."
      />
    </div>
  );
}
