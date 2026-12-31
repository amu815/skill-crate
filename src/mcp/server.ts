import * as readline from 'node:readline';
import { evaluateCrate } from '../eval/evaluate.js';
import { lintRawSkillContent } from '../linter/lint.js';
import { loadRegistry } from '../registry/loader.js';
import { SkillSearchIndex } from '../search/bm25.js';
import {
  PACKAGE_VERSION,
  SKILL_CATEGORIES,
  type LoadedSkill,
  type SkillCategory,
} from '../types.js';

export const SUPPORTED_MCP_PROTOCOL_VERSIONS = [
  '2024-11-05',
  '2025-03-26',
  '2025-06-18',
  '2025-11-25',
] as const;

export interface McpServerOptions {
  registryDir?: string;
  input?: NodeJS.ReadableStream;
  output?: NodeJS.WritableStream;
  errorOutput?: NodeJS.WritableStream;
}

export interface JsonRpcErrorObject {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: JsonRpcErrorObject;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function negotiateProtocolVersion(requested: unknown): string {
  if (typeof requested === 'string') {
    if ((SUPPORTED_MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requested)) {
      return requested;
    }
    if (requested >= '2025-') {
      return '2025-11-25';
    }
  }
  return '2024-11-05';
}

const MCP_TOOLS_DEFINITION = [
  {
    name: 'crate_search',
    description:
      'Search curated, security-audited engineering SKILL.md entries in skill-crate using weighted BM25 ranking.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Natural-language task prompt or technical keywords to search.',
        },
        category: {
          type: 'string',
          enum: [...SKILL_CATEGORIES],
          description: 'Optional skill category filter.',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          description: 'Maximum number of results to return (default: 5).',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'crate_get_skill',
    description:
      'Retrieve full SKILL.md instructions, metadata, token budget metrics, and SHA-256 digest for a skill ID.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        skillId: {
          type: 'string',
          description: 'Kebab-case skill identifier (e.g., from crate_search).',
        },
      },
      required: ['skillId'],
      additionalProperties: false,
    },
  },
  {
    name: 'crate_lint_skill',
    description:
      'Run the deterministic quality, token-budget, and security linter (Unicode stealth, prompt injection, secrets, dangerous commands) on raw SKILL.md content.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        content: {
          type: 'string',
          description: 'Full raw SKILL.md text including YAML frontmatter.',
        },
        name: {
          type: 'string',
          description: 'Optional expected kebab-case skill ID to validate frontmatter name match.',
        },
      },
      required: ['content'],
      additionalProperties: false,
    },
  },
  {
    name: 'crate_eval_summary',
    description:
      'Run deterministic cross-skill BM25 trigger evaluation and security audit across the loaded skill-crate registry.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
] as const;

function loadSkillsSafe(registryDir?: string): LoadedSkill[] {
  try {
    return loadRegistry(registryDir);
  } catch {
    return [];
  }
}

function executeToolCall(
  toolName: string,
  args: Record<string, unknown>,
  options?: McpServerOptions,
): { result?: unknown; rpcError?: JsonRpcErrorObject } {
  switch (toolName) {
    case 'crate_search': {
      const query = args['query'];
      if (typeof query !== 'string' || query.trim().length === 0) {
        return {
          result: {
            isError: true,
            content: [{ type: 'text', text: 'Parameter "query" must be a non-empty string.' }],
          },
        };
      }

      const rawCategory = args['category'];
      let category: SkillCategory | undefined;
      if (rawCategory !== undefined) {
        if (
          typeof rawCategory !== 'string' ||
          !(SKILL_CATEGORIES as readonly string[]).includes(rawCategory)
        ) {
          return {
            result: {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: `Invalid category "${String(rawCategory)}". Must be one of: ${SKILL_CATEGORIES.join(', ')}.`,
                },
              ],
            },
          };
        }
        category = rawCategory as SkillCategory;
      }

      const rawLimit = args['limit'];
      const limit =
        typeof rawLimit === 'number' && Number.isFinite(rawLimit)
          ? Math.max(1, Math.min(50, Math.floor(rawLimit)))
          : 5;

      const skills = loadSkillsSafe(options?.registryDir);
      const index = new SkillSearchIndex(skills);
      const hits = index.search(query, { category, limit });

      const payload = {
        query,
        totalMatches: hits.length,
        hits: hits.map((h) => ({
          id: h.skill.id,
          title: h.skill.meta.title,
          category: h.skill.meta.category,
          pack: h.skill.meta.pack,
          score: h.score,
          totalTokens: h.skill.totalTokens,
          summary: h.skill.meta.summary,
          tags: h.skill.meta.tags,
          matchedTerms: h.matchedTerms,
          installCommand: `npx skill-crate add ${h.skill.id} --to claude`,
        })),
      };

      return {
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        },
      };
    }

    case 'crate_get_skill': {
      const skillId = args['skillId'];
      if (typeof skillId !== 'string' || skillId.trim().length === 0) {
        return {
          result: {
            isError: true,
            content: [{ type: 'text', text: 'Parameter "skillId" must be a non-empty string.' }],
          },
        };
      }

      const skills = loadSkillsSafe(options?.registryDir);
      const found = skills.find((s) => s.id === skillId.trim());
      if (!found) {
        return {
          result: {
            isError: true,
            content: [{ type: 'text', text: `Skill "${skillId}" not found in registry.` }],
          },
        };
      }

      const payload = {
        id: found.id,
        meta: found.meta,
        frontmatterTokens: found.frontmatterTokens,
        bodyTokens: found.bodyTokens,
        totalTokens: found.totalTokens,
        sha256: found.sha256,
        content: found.rawContent,
      };

      return {
        result: {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        },
      };
    }

    case 'crate_lint_skill': {
      const content = args['content'];
      if (typeof content !== 'string') {
        return {
          result: {
            isError: true,
            content: [{ type: 'text', text: 'Parameter "content" must be a string.' }],
          },
        };
      }
      const name = typeof args['name'] === 'string' && args['name'].trim() ? args['name'].trim() : undefined;
      const virtualPath = name ? `${name}/SKILL.md` : 'SKILL.md';
      const report = lintRawSkillContent(content, virtualPath, {
        expectedId: name,
        checkFolderMatch: Boolean(name),
      });

      return {
        result: {
          content: [{ type: 'text', text: JSON.stringify(report, null, 2) }],
        },
      };
    }

    case 'crate_eval_summary': {
      const skills = loadSkillsSafe(options?.registryDir);
      const evalReport = evaluateCrate(skills);
      const summaryPayload = {
        version: evalReport.version,
        evaluatedAt: evalReport.evaluatedAt,
        totalSkills: evalReport.totalSkills,
        passedSkills: evalReport.passedSkills,
        allPassed: evalReport.allPassed,
        avgTokens: evalReport.avgTokens,
        avgBodyTokens: evalReport.avgBodyTokens,
        securityPassRate: evalReport.securityPassRate,
        structurePassRate: evalReport.structurePassRate,
        meanPrecision: evalReport.meanPrecision,
        meanRecall: evalReport.meanRecall,
        meanF1: evalReport.meanF1,
        meanQualityScore: evalReport.meanQualityScore,
        skills: evalReport.results.map((r) => ({
          skillId: r.skillId,
          category: r.category,
          pack: r.pack,
          totalTokens: r.totalTokens,
          precision: r.precision,
          recall: r.recall,
          f1: r.f1,
          structurePass: r.structurePass,
          securityPassed: r.securityPassed,
          qualityScore: r.qualityScore,
          passed: r.passed,
        })),
      };

      return {
        result: {
          content: [{ type: 'text', text: JSON.stringify(summaryPayload, null, 2) }],
        },
      };
    }

    default:
      return {
        rpcError: {
          code: -32602,
          message: `Unknown tool "${toolName}".`,
        },
      };
  }
}

/**
 * Processes a single parsed JSON-RPC 2.0 request or notification.
 * Returns `null` for notifications (messages without an `id` property).
 */
export function handleMcpRequest(
  rawMessage: unknown,
  options?: McpServerOptions,
): JsonRpcResponse | null {
  if (!isRecord(rawMessage) || rawMessage['jsonrpc'] !== '2.0') {
    const fallbackId =
      isRecord(rawMessage) &&
      (typeof rawMessage['id'] === 'string' || typeof rawMessage['id'] === 'number')
        ? rawMessage['id']
        : null;
    return {
      jsonrpc: '2.0',
      id: fallbackId,
      error: {
        code: -32600,
        message: 'Invalid Request: expected JSON-RPC 2.0 object.',
      },
    };
  }

  const hasId = Object.prototype.hasOwnProperty.call(rawMessage, 'id');
  const rawId = rawMessage['id'];
  const id: string | number | null =
    typeof rawId === 'string' || typeof rawId === 'number' ? rawId : null;
  const method = rawMessage['method'];

  if (typeof method !== 'string') {
    if (!hasId) {
      return null;
    }
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32600,
        message: 'Invalid Request: missing string "method".',
      },
    };
  }

  // JSON-RPC notifications (e.g. `notifications/initialized`, `notifications/cancelled`) produce no response
  if (!hasId) {
    return null;
  }

  const params = isRecord(rawMessage['params']) ? rawMessage['params'] : {};

  switch (method) {
    case 'initialize': {
      const protocolVersion = negotiateProtocolVersion(params['protocolVersion']);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: {
            tools: {},
          },
          serverInfo: {
            name: 'skill-crate',
            version: PACKAGE_VERSION,
          },
        },
      };
    }

    case 'ping': {
      return {
        jsonrpc: '2.0',
        id,
        result: {},
      };
    }

    case 'tools/list': {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          tools: MCP_TOOLS_DEFINITION,
        },
      };
    }

    case 'tools/call': {
      const toolName = params['name'];
      if (typeof toolName !== 'string' || !toolName) {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32602,
            message: 'Invalid params: missing tool "name".',
          },
        };
      }
      const toolArgs = isRecord(params['arguments']) ? params['arguments'] : {};
      const outcome = executeToolCall(toolName, toolArgs, options);
      if (outcome.rpcError) {
        return {
          jsonrpc: '2.0',
          id,
          error: outcome.rpcError,
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        result: outcome.result,
      };
    }

    case 'resources/list': {
      return {
        jsonrpc: '2.0',
        id,
        result: { resources: [] },
      };
    }

    case 'prompts/list': {
      return {
        jsonrpc: '2.0',
        id,
        result: { prompts: [] },
      };
    }

    default:
      return {
        jsonrpc: '2.0',
        id,
        error: {
          code: -32601,
          message: `Method not found: ${method}`,
        },
      };
  }
}

/**
 * Starts the NDJSON stdio MCP server. Never writes non-JSON output to `stdout`.
 */
export function startMcpServer(options?: McpServerOptions): Promise<void> {
  const input = options?.input ?? process.stdin;
  const output = options?.output ?? process.stdout;
  const errorOutput = options?.errorOutput ?? process.stderr;

  return new Promise<void>((resolve) => {
    const rl = readline.createInterface({
      input,
      crlfDelay: Infinity,
      terminal: false,
    });

    const writeJsonLine = (payload: JsonRpcResponse | JsonRpcResponse[]): void => {
      output.write(JSON.stringify(payload) + '\n');
    };

    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        errorOutput.write(
          `[skill-crate mcp] JSON parse error: ${err instanceof Error ? err.message : String(err)}\n`,
        );
        writeJsonLine({
          jsonrpc: '2.0',
          id: null,
          error: {
            code: -32700,
            message: 'Parse error: invalid JSON payload.',
          },
        });
        return;
      }

      try {
        if (Array.isArray(parsed)) {
          if (parsed.length === 0) {
            writeJsonLine({
              jsonrpc: '2.0',
              id: null,
              error: { code: -32600, message: 'Invalid Request: empty batch.' },
            });
            return;
          }
          const responses: JsonRpcResponse[] = [];
          for (const item of parsed) {
            const res = handleMcpRequest(item, options);
            if (res) {
              responses.push(res);
            }
          }
          if (responses.length > 0) {
            writeJsonLine(responses);
          }
          return;
        }

        const response = handleMcpRequest(parsed, options);
        if (response) {
          writeJsonLine(response);
        }
      } catch (err) {
        errorOutput.write(
          `[skill-crate mcp] Internal handler error: ${err instanceof Error ? err.message : String(err)}\n`,
        );
        writeJsonLine({
          jsonrpc: '2.0',
          id: null,
          error: {
            code: -32603,
            message: 'Internal JSON-RPC error.',
          },
        });
      }
    });

    rl.on('close', () => {
      resolve();
    });
  });
}
