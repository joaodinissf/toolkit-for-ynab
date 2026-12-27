jest.useFakeTimers();
jest.mock('toolkit/extension/utils/ynab');
jest.mock('toolkit/extension/listeners/observeListener');
jest.mock('toolkit/extension/listeners/routeChangeListener');
import { YNABToolkit } from './ynab-toolkit';
import { allToolkitSettings } from 'toolkit/core/settings';
import { isYNABReady } from 'toolkit/extension/utils/ynab';
import { readyYNAB, unreadyYNAB } from 'toolkit/test/setup';
import {
  OutboundMessageType,
  InboundMessageType,
  BootstrapMessage,
  TOOLKIT_MESSAGE_CHANNEL,
} from 'toolkit/core/messages';
import type { YNABToolkitObject } from 'toolkit/types/toolkit';

const mockIsYNABReady = isYNABReady as jest.Mock;

const setup = (setupOptions = {}) => {
  const options = {
    initialize: true,
    sendBootstrap: false,
    ...setupOptions,
  };

  let messageCallback: EventListener;
  const addEventListenerSpy = jest
    .spyOn(window, 'addEventListener')
    .mockImplementation((_, callback: any) => {
      messageCallback = callback;
    });

  const postMessageSpy = jest.spyOn(window, 'postMessage');
  const callMessageListener = (eventOverrides: Partial<MessageEvent> = {}) => {
    const defaultEvent = {
      source: window,
      origin: window.location.origin,
      data: bootstrapData,
    } as unknown as MessageEvent;

    messageCallback({ ...defaultEvent, ...eventOverrides } as unknown as MessageEvent);
  };

  const ynabToolkit = new YNABToolkit();
  if (options.initialize) {
    ynabToolkit.initializeToolkit();
  }

  const bootstrapData: BootstrapMessage['data'] = {
    channel: TOOLKIT_MESSAGE_CHANNEL,
    type: InboundMessageType.Bootstrap,
    ynabToolKit: {
      assets: {
        logo: 'logoURL',
      },
      environment: 'test' as YNABToolkitObject['environment'],
      extensionId: 'extensionId',
      name: 'extension',
      version: 'extensionVersion',
      options: {} as any,
    },
  };

  allToolkitSettings.forEach((setting) => {
    bootstrapData.ynabToolKit.options[setting.name] = false;
  });

  if (options.sendBootstrap) {
    callMessageListener();
  }

  return {
    addEventListenerSpy,
    callMessageListener,
    postMessageSpy,
    bootstrapData,
    ynabToolkit,
  };
};

describe('YNABToolkit', () => {
  beforeEach(() => {
    unreadyYNAB();
  });

  afterEach(() => {
    jest.clearAllTimers();
  });

  describe('.initializeToolkit()', () => {
    it('should attach a message listener to the window', () => {
      const { addEventListenerSpy, ynabToolkit } = setup({ initialize: false });
      ynabToolkit.initializeToolkit();
      expect(addEventListenerSpy).toHaveBeenCalledWith('message', expect.any(Function));
    });

    it('should postMessage the toolkit loaded message', () => {
      const { postMessageSpy, ynabToolkit } = setup({ initialize: false });
      ynabToolkit.initializeToolkit();
      expect(postMessageSpy).toHaveBeenCalledWith(
        {
          channel: TOOLKIT_MESSAGE_CHANNEL,
          type: OutboundMessageType.ToolkitLoaded,
        },
        window.location.origin,
      );
    });
  });

  describe('once the InboundMessageType.Bootstrap message is received', () => {
    it('should create the ynabToolKit global object', () => {
      const { bootstrapData } = setup({ sendBootstrap: true });
      expect(window.ynabToolKit).toMatchObject(bootstrapData.ynabToolKit);
    });

    it('should poll for YNAB to be ready', () => {
      mockIsYNABReady.mockReturnValueOnce(false);

      const { bootstrapData } = setup({ sendBootstrap: true });

      // first poll attempt
      jest.runOnlyPendingTimers();
      expect(window.ynabToolKit.invokeFeature).toBeUndefined();

      // second poll attempt
      mockIsYNABReady.mockReturnValueOnce(false);
      jest.runOnlyPendingTimers();
      expect(window.ynabToolKit.invokeFeature).toBeUndefined();

      // third poll attempt
      readyYNAB({ ynabToolKit: bootstrapData.ynabToolKit });
      mockIsYNABReady.mockReturnValueOnce(true);
      jest.runOnlyPendingTimers();
      expect(window.ynabToolKit.invokeFeature).toEqual(expect.any(Function));
    });

    describe('once YNAB is ready', () => {
      it('should set invokeFeature on the global ynabToolKit object', () => {
        readyYNAB();
        mockIsYNABReady.mockReturnValueOnce(true);
        setup({ sendBootstrap: true });
        expect(window.ynabToolKit.invokeFeature).toEqual(expect.any(Function));
      });

      it('should apply the globalCSS to the HEAD', () => {
        readyYNAB();
        mockIsYNABReady.mockReturnValueOnce(true);
        setup({ sendBootstrap: true });
        expect($('head #tk-global-styles').length).toEqual(1);
      });
    });
  });

  describe('message validation', () => {
    it('ignores messages sent without the toolkit channel token', () => {
      const { callMessageListener, bootstrapData } = setup();
      callMessageListener({ data: { ...bootstrapData, channel: 'invalid-channel' } as any });

      expect(window.ynabToolKit).toBeUndefined();
    });

    it('ignores messages from other origins', () => {
      const { callMessageListener } = setup();
      callMessageListener({ origin: 'https://example.com' } as any);
      expect(window.ynabToolKit).toBeUndefined();
    });
  });

  describe('when two copies of the extension are installed', () => {
    const ownScript = 'chrome-extension://own/web-accessibles/ynab-toolkit.js';
    const featureCount = (toolkit: YNABToolkit) => (toolkit as any).featureInstances.length;

    // The module reads its own URL and looks for another copy while it is evaluated.
    const loadCopy = (utils?: unknown) => {
      window.__toolkitUtils = utils;
      Object.defineProperty(document, 'currentScript', {
        configurable: true,
        value: { src: ownScript },
      });
      let Copy: typeof YNABToolkit;
      jest.isolateModules(() => {
        Copy = require('./ynab-toolkit').YNABToolkit;
      });
      delete (document as any).currentScript;
      return new Copy!();
    };

    const send = (toolkit: YNABToolkit, data: unknown) =>
      (toolkit as any).onBackgroundMessage({
        source: window,
        origin: window.location.origin,
        data,
      });

    const bootstrapFrom = (host: string) => {
      const { bootstrapData } = setup({ initialize: false });
      return {
        ...bootstrapData,
        ynabToolKit: {
          ...bootstrapData.ynabToolKit,
          extensionId: host,
          assets: { logo: `chrome-extension://${host}/logo.png` },
        },
      };
    };

    it('stays off when another copy loaded first', () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const postMessage = jest.spyOn(window, 'postMessage');
      postMessage.mockClear();

      loadCopy({}).initializeToolkit();

      expect(postMessage).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Another copy'));
      warn.mockRestore();
    });

    it("ignores the other copy's bootstrap and any repeat of its own", () => {
      const toolkit = loadCopy();

      send(toolkit, bootstrapFrom('other'));
      expect(featureCount(toolkit)).toBe(0);

      send(toolkit, bootstrapFrom('own'));
      const count = featureCount(toolkit);
      expect(count).toBeGreaterThan(0);
      expect(window.ynabToolKit.extensionId).toBe('own');

      send(toolkit, bootstrapFrom('own'));
      expect(featureCount(toolkit)).toBe(count);
    });

    it("ignores setting changes made in the other copy's options", () => {
      const toolkit = loadCopy();
      send(toolkit, bootstrapFrom('own'));
      const [feature] = (toolkit as any).featureInstances;
      const change = (extensionId: string) =>
        send(toolkit, {
          channel: TOOLKIT_MESSAGE_CHANNEL,
          type: InboundMessageType.SettingChanged,
          extensionId,
          setting: { name: feature.constructor.name, value: false },
        });
      feature.settings.enabled = true;
      feature.removeListeners = jest.fn();
      feature.destroy = jest.fn();

      change('other');
      expect(feature.settings.enabled).toBe(true);
      change('own');
      expect(feature.settings.enabled).toBe(false);
    });
  });
});
