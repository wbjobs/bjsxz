import { AutoIntegrate } from './auto-integrate';

const appModuleWithMarkers = `import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
// #region auto-gen-import
// #endregion auto-gen-import
// hand-edited line must survive
@Module({
  imports: [
    AuthModule,
    // SomeDisabledModule (kept commented by hand)
    // #region auto-gen-module
    // #endregion auto-gen-module
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
`;

const appModuleNoMarkers = `import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
@Module({
  imports: [AuthModule],
})
export class AppModule {}
`;

const businessWithMarkers = `const layout = () => import('@/views/layout/Index.vue');
const rotes = [
    {
        path: '/business',
        name: 'business',
        component: layout,
        meta: { title: '业务管理' },
        children: [
            {
                path: 'member',
                component: () => import('@/views/memberManagement/Index.vue'),
                name: 'member',
                meta: { title: '会员管理' }
            },
            // #region auto-gen-route
            // #endregion auto-gen-route
        ]
    }];
export default rotes;
`;

const businessNoMarkers = `const layout = () => import('@/views/layout/Index.vue');
const rotes = [
    {
        path: '/business',
        name: 'business',
        component: layout,
        children: [
            {
                path: 'member',
                component: () => import('@/views/memberManagement/Index.vue'),
                name: 'member',
                meta: { title: '会员管理' }
            },
        ]
    }];
export default rotes;
`;

describe('AutoIntegrate.registerBackendModule', () => {
    const ai = new AutoIntegrate();
    const opts = { className: 'WalletLogModule', importPath: './wallet-log/wallet-log.module' };

    it('adds the import line and the imports-array entry when absent', () => {
        const r = ai.registerBackendModule(appModuleWithMarkers, opts);
        expect(r.action).toBe('added');
        expect(r.content).toContain("import { WalletLogModule } from './wallet-log/wallet-log.module';");
        expect(r.content).toMatch(/WalletLogModule,/);
        // surrounding content preserved
        expect(r.content).toContain('// hand-edited line must survive');
        expect(r.content).toContain('// SomeDisabledModule (kept commented by hand)');
        // markers preserved for next run
        expect(r.content).toContain('// #endregion auto-gen-import');
        expect(r.content).toContain('// #endregion auto-gen-module');
    });

    it('skips when the module class is already in the imports array', () => {
        const already = appModuleWithMarkers.replace(
            '    // #endregion auto-gen-module',
            '    WalletLogModule,\n    // #endregion auto-gen-module',
        );
        const r = ai.registerBackendModule(already, opts);
        expect(r.action).toBe('skipped-exists');
        expect(r.content).toBe(already);
    });

    it('skips when the module was imported by hand outside the marker region', () => {
        const handEdited = `import { WalletLogModule } from './wallet-log/wallet-log.module';\n${appModuleWithMarkers}`;
        const r = ai.registerBackendModule(handEdited, opts);
        expect(r.action).toBe('skipped-exists');
        expect(r.content).toBe(handEdited);
    });

    it('returns missing-marker and leaves content untouched when markers are absent', () => {
        const r = ai.registerBackendModule(appModuleNoMarkers, opts);
        expect(r.action).toBe('missing-marker');
        expect(r.content).toBe(appModuleNoMarkers);
    });

    it('is idempotent across repeated runs', () => {
        const first = ai.registerBackendModule(appModuleWithMarkers, opts);
        const second = ai.registerBackendModule(first.content, opts);
        expect(first.action).toBe('added');
        expect(second.action).toBe('skipped-exists');
        expect(second.content).toBe(first.content);
    });
});

describe('AutoIntegrate.registerFrontendRoute', () => {
    const ai = new AutoIntegrate();
    const opts = {
        path: 'walletLog',
        name: 'walletLog',
        componentPath: '@/views/walletLog/Index.vue',
        title: '钱包日志',
    };

    it('adds a route entry when absent', () => {
        const r = ai.registerFrontendRoute(businessWithMarkers, opts);
        expect(r.action).toBe('added');
        expect(r.content).toContain("path: 'walletLog'");
        expect(r.content).toContain("name: 'walletLog'");
        expect(r.content).toContain("() => import('@/views/walletLog/Index.vue')");
        expect(r.content).toContain("title: '钱包日志'");
        // existing route preserved
        expect(r.content).toContain("path: 'member'");
        expect(r.content).toContain('// #endregion auto-gen-route');
    });

    it('skips when a route with the same name already exists', () => {
        const r = ai.registerFrontendRoute(businessWithMarkers, {
            path: 'member',
            name: 'member',
            componentPath: '@/views/memberManagement/Index.vue',
            title: '会员管理',
        });
        expect(r.action).toBe('skipped-exists');
        expect(r.content).toBe(businessWithMarkers);
    });

    it('returns missing-marker and leaves content untouched when markers are absent', () => {
        const r = ai.registerFrontendRoute(businessNoMarkers, opts);
        expect(r.action).toBe('missing-marker');
        expect(r.content).toBe(businessNoMarkers);
    });

    it('is idempotent across repeated runs', () => {
        const first = ai.registerFrontendRoute(businessWithMarkers, opts);
        const second = ai.registerFrontendRoute(first.content, opts);
        expect(first.action).toBe('added');
        expect(second.action).toBe('skipped-exists');
        expect(second.content).toBe(first.content);
    });
});
