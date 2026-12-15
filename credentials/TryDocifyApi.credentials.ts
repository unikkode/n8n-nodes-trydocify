import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class TryDocifyApi implements ICredentialType {
	name = 'tryDocifyApi';

	displayName = 'TryDocify API';

	icon = { light: 'file:trydocify.svg', dark: 'file:trydocify.dark.svg' } as const;

	documentationUrl = 'https://trydocify.com/docs#authentication';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Starts with dfy_live_. Get a free key (50 PDFs a month) at https://trydocify.com/signup.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.trydocify.com',
			description: 'Only change this if you were given a different API address',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/api/v1/usage',
		},
	};
}
