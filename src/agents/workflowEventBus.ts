import { EventEmitter } from 'node:events';

export type WorkflowEventType =
  | 'session_started'
  | 'turn_started'
  | 'agent_step'
  | 'turn_complete'
  | 'finalize_started'
  | 'finalize_complete';

export interface LiveTraceEventPayload {
  id?: number;
  agentName: string;
  stepOrder: number;
  status: string;
  latencyMs: number;
  inputSummary: Record<string, unknown>;
  outputData: Record<string, unknown>;
}

export interface WorkflowStreamEvent {
  eventId: string;
  type: WorkflowEventType;
  sessionId: number;
  turnIndex?: number;
  phase?: 'turn' | 'finalize' | 'opening';
  nodeName?: string;
  topicName?: string;
  mode?: string;
  currentDifficulty?: string;
  nextDifficulty?: string;
  questionText?: string;
  answerPreview?: string;
  totalScore?: number;
  flaggedForFacultyReview?: boolean;
  trace?: LiveTraceEventPayload;
  timestamp: string;
}

const MAX_RECENT_EVENTS = 100;

class LangGraphWorkflowEventBus {
  private emitter = new EventEmitter();
  private recentEvents: WorkflowStreamEvent[] = [];
  private seq = 0;

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  emitEvent(
    event: Omit<WorkflowStreamEvent, 'eventId' | 'timestamp'>,
  ): WorkflowStreamEvent {
    this.seq += 1;
    const envelope: WorkflowStreamEvent = {
      ...event,
      eventId: `wf-${Date.now()}-${this.seq}`,
      timestamp: new Date().toISOString(),
    };

    this.recentEvents.push(envelope);
    if (this.recentEvents.length > MAX_RECENT_EVENTS) {
      this.recentEvents.shift();
    }

    this.emitter.emit('workflow_event', envelope);
    return envelope;
  }

  getRecentEvents(sessionId?: number | null): WorkflowStreamEvent[] {
    if (typeof sessionId === 'number' && Number.isInteger(sessionId)) {
      return this.recentEvents.filter((ev) => ev.sessionId === sessionId);
    }
    return [...this.recentEvents];
  }

  subscribe(listener: (event: WorkflowStreamEvent) => void): () => void {
    this.emitter.on('workflow_event', listener);
    return () => {
      this.emitter.off('workflow_event', listener);
    };
  }
}

export const workflowEventBus = new LangGraphWorkflowEventBus();
