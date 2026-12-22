#import "Taps.h"

/// What the test tool uses inside for every touch.
@interface NSObject (FingerEvents)
+ (id)sharedDevice;
- (id)eventSynthesizer;
- (id)initForTouchAtPoint:(CGPoint)point offset:(double)offset;
- (void)liftUpAtOffset:(double)offset;
- (id)initWithName:(NSString *)name interfaceOrientation:(NSInteger)orientation;
- (void)addPointerEventPath:(id)path;
- (void)synthesizeEvent:(id)record completion:(void (^)(BOOL, NSError *))completion;
@end

BOOL FingerTaps(CGPoint point, NSInteger count, double every, double lasting) {
    Class path = NSClassFromString(@"XCPointerEventPath");
    Class record = NSClassFromString(@"XCSynthesizedEventRecord");
    Class device = NSClassFromString(@"XCUIDevice");
    if (![path instancesRespondToSelector:@selector(initForTouchAtPoint:offset:)] || ![path instancesRespondToSelector:@selector(liftUpAtOffset:)] ||
        ![record instancesRespondToSelector:@selector(initWithName:interfaceOrientation:)] || ![record instancesRespondToSelector:@selector(addPointerEventPath:)] ||
        ![device respondsToSelector:@selector(sharedDevice)] || ![device instancesRespondToSelector:@selector(eventSynthesizer)]) {
        NSLog(@"no quick taps here: %@ %@ %@", path, record, device);
        return NO;
    }
    @try {
        id tool = [[device sharedDevice] eventSynthesizer];
        if (![tool respondsToSelector:@selector(synthesizeEvent:completion:)]) { NSLog(@"no quick taps with %@", tool); return NO; }
        id all = [[record alloc] initWithName:@"taps" interfaceOrientation:1];
        for (NSInteger i = 0; i < count; i++) {
            id one = [[path alloc] initForTouchAtPoint:point offset:i * every];
            [one liftUpAtOffset:i * every + lasting];
            [all addPointerEventPath:one];
        }
        __block BOOL done = NO;
        __block BOOL good = NO;
        [tool synthesizeEvent:all completion:^(BOOL result, NSError *error) {
            if (error) NSLog(@"quick taps: %@", error);
            good = result && error == nil;
            done = YES;
        }];
        NSDate *limit = [NSDate dateWithTimeIntervalSinceNow:10];
        while (!done && limit.timeIntervalSinceNow > 0) {
            [[NSRunLoop currentRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.01]];
        }
        return good;
    } @catch (NSException *problem) {
        NSLog(@"quick taps: %@", problem);
        return NO;
    }
}
