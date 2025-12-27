export type Plan = 'Basic' | 'Pro' | 'Enterprise';
export type ClientStatus = 'Active' | 'Deploying' | 'Paused' | 'Error';

export interface Features {
    points: boolean;
    inventory: boolean;
    sms: boolean;
    onlineOrdering: boolean;
    mobileApp: boolean;
}

export interface Client {
    id: string;
    name: string;
    projectId: string;
    logo?: string;
    version: string;
    plan: Plan;
    status: ClientStatus;
    features: Features;
    lastDeployed?: string;
}
