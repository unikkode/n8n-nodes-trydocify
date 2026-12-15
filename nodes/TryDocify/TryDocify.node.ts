import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';

const SAMPLE_DOCUMENT = JSON.stringify(
	{
		fileName: 'invoice-1001.pdf',
		title: 'Invoice #1001',
		blocks: [
			{ type: 'keyValue', items: [{ key: 'Billed to', value: 'Globex Corp.' }] },
			{
				type: 'table',
				columns: [{ header: 'Item' }, { header: 'Amount', align: 'right' }],
				rows: [['Design audit', '$1,200.00']],
				footer: [['Total', '$1,200.00']],
			},
		],
	},
	null,
	2,
);

/** The JSON envelope /api/v1/generate returns for Accept: application/json. */
interface GenerateResponse {
	fileName: string;
	contentType: string;
	sizeBytes: number;
	pageCount: number | null;
	creditsRemaining: number;
	renderTimeMs: number;
	test: boolean;
	testRendersRemaining: number | null;
	data: string;
}

interface Problem {
	code?: string;
	title?: string;
	detail?: string;
	errors?: Record<string, string[]>;
	traceId?: string;
}

/** The API's RFC 9457 problem document from a failed request, wherever the HTTP helper put it. */
function problemFrom(error: unknown): Problem | undefined {
	const candidate = error as {
		response?: { data?: unknown; body?: unknown };
		cause?: { response?: { data?: unknown } };
	};
	const data =
		candidate?.response?.data ?? candidate?.response?.body ?? candidate?.cause?.response?.data;
	if (typeof data === 'string') {
		try {
			return JSON.parse(data) as Problem;
		} catch {
			return undefined;
		}
	}
	return data && typeof data === 'object' && 'code' in data ? (data as Problem) : undefined;
}

export class TryDocify implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'TryDocify',
		name: 'tryDocify',
		icon: { light: 'file:trydocify.svg', dark: 'file:trydocify.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] === "usage" ? "Get usage" : "Generate PDF"}}',
		description: 'Generate PDFs (invoices, receipts, reports) from JSON with the TryDocify API',
		defaults: { name: 'TryDocify' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'tryDocifyApi', required: true }],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Generate PDF',
						value: 'generate',
						action: 'Generate a PDF from JSON',
						description: 'Render a JSON document as a PDF file',
					},
					{
						name: 'Get Usage',
						value: 'usage',
						action: 'Get plan and remaining credits',
						description: 'Plan, remaining credits and today’s free test renders',
					},
				],
				default: 'generate',
			},
			{
				displayName: 'Document',
				name: 'document',
				type: 'json',
				default: SAMPLE_DOCUMENT,
				required: true,
				displayOptions: { show: { operation: ['generate'] } },
				description:
					'The TryDocify document: blocks (heading, paragraph, list, keyValue, table, note, image, divider, spacer, pageBreak) plus optional title, header, footer and theme. Use expressions to fill in values from previous nodes. Reference: https://trydocify.com/docs#document.',
			},
			{
				displayName: 'Put Output File in Field',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				displayOptions: { show: { operation: ['generate'] } },
				description:
					'The binary field the PDF is written to, for example for a Gmail or Google Drive node',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add option',
				default: {},
				displayOptions: { show: { operation: ['generate'] } },
				options: [
					{
						displayName: 'File Name',
						name: 'fileName',
						type: 'string',
						default: '',
						description: 'Overrides the document’s fileName. ".pdf" is added when missing.',
					},
					{
						displayName: 'Test Mode',
						name: 'test',
						type: 'boolean',
						default: false,
						description:
							'Whether to make a free, watermarked test render that uses no credit (200 per key per day)',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const results: INodeExecutionData[] = [];
		const credentials = await this.getCredentials('tryDocifyApi');
		const baseUrl = String(credentials.baseUrl || 'https://api.trydocify.com').replace(/\/+$/, '');

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;

				if (operation === 'usage') {
					const usage = (await this.helpers.httpRequestWithAuthentication.call(
						this,
						'tryDocifyApi',
						{
							method: 'GET',
							url: `${baseUrl}/api/v1/usage`,
							json: true,
						},
					)) as IDataObject;
					results.push({ json: usage, pairedItem: { item: i } });
					continue;
				}

				const raw = this.getNodeParameter('document', i) as string | IDataObject;
				let document: IDataObject;
				try {
					document = (typeof raw === 'string' ? JSON.parse(raw) : raw) as IDataObject;
				} catch (error) {
					throw new NodeOperationError(
						this.getNode(),
						`Document is not valid JSON: ${(error as Error).message}`,
						{ itemIndex: i },
					);
				}

				if (!document || typeof document !== 'object' || !Array.isArray(document.blocks)) {
					throw new NodeOperationError(this.getNode(), 'The document needs a "blocks" array', {
						itemIndex: i,
					});
				}

				const options = this.getNodeParameter('options', i, {}) as {
					fileName?: string;
					test?: boolean;
				};
				if (options.fileName) document.fileName = options.fileName;
				if (options.test) document.test = true;

				const response = (await this.helpers.httpRequestWithAuthentication.call(
					this,
					'tryDocifyApi',
					{
						method: 'POST',
						url: `${baseUrl}/api/v1/generate`,
						headers: { Accept: 'application/json' },
						body: document,
						json: true,
					},
				)) as GenerateResponse;

				const binaryPropertyName = this.getNodeParameter('binaryPropertyName', i) as string;
				const binary = await this.helpers.prepareBinaryData(
					Buffer.from(response.data, 'base64'),
					response.fileName,
					'application/pdf',
				);

				results.push({
					json: {
						fileName: response.fileName,
						pageCount: response.pageCount,
						sizeBytes: response.sizeBytes,
						renderTimeMs: response.renderTimeMs,
						creditsRemaining: response.creditsRemaining,
						test: response.test,
						testRendersRemaining: response.testRendersRemaining,
					},
					binary: { [binaryPropertyName]: binary },
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					const problem = problemFrom(error);
					results.push({
						json: {
							error: problem?.detail
								? `${problem.title ?? ''} ${problem.detail}`.trim()
								: (error as Error).message,
							...(problem ?? {}),
						},
						pairedItem: { item: i },
					});
					continue;
				}

				// NodeOperationError's constructor returns an existing NodeOperationError unchanged.
				if (error instanceof NodeOperationError)
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [results];
	}
}
